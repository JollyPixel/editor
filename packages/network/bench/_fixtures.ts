// Import Third-party Dependencies
import pino from "pino";
import { LogLayer } from "loglayer";
import { PinoTransport } from "@loglayer/transport-pino";
import { mulberry32 } from "@jolly-pixel/bench";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  CATCH_UP_EVENT,
  Extension,
  MessageProtocol,
  SNAPSHOT_EVENT,
  commandVariant,
  withCommandHeader,
  withEvent,
  type ClientConnection,
  type ClientHandle,
  type ClientSocket,
  type ClientSocketEvent,
  type ClientSocketEventType,
  type Frame,
  type Logger,
  type MessageProtocols,
  type NetworkCommandHeader,
  type PeerIdentity,
  type RightsMap,
  type RoomContext,
  type RoomPeer
} from "../src/index.ts";

// CONSTANTS
const kAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const kStrokePoints = 32;
const kVersion = z.int().check(z.minimum(0));

export const ROOM_NAME = "texture:bench";
export const EXTENSION_NAME = "pixel-art";
export const PRESENCE_KEY = "cursor";

export interface BenchCommand extends NetworkCommandHeader {
  action: string;
  color: number;
  xy: number[];
}

export interface BenchSnapshot {
  pixels: string;
}

export function silentLogger(): Logger {
  return new LogLayer({
    transport: new PinoTransport({
      logger: pino({ level: "error" })
    })
  }).setLevel("error");
}

export function actionName(
  variant: number
): string {
  return `stroke-${variant}`;
}

export function commandProtocol(
  variants: number
): MessageProtocol {
  const pixel = z.int().check(z.minimum(0));

  return new MessageProtocol(z.union(
    Array.from({ length: variants }, (_, variant) => withCommandHeader(
      commandVariant(actionName(variant), {
        color: pixel,
        xy: z.array(pixel)
      })
    ))
  ));
}

export interface BenchProtocols extends MessageProtocols {
  readonly inbound: MessageProtocol;
  readonly outbound: MessageProtocol;
}

export function benchProtocols(
  variants: number
): BenchProtocols {
  const command = commandProtocol(variants);

  return {
    inbound: command,
    outbound: new MessageProtocol(
      z.union([
        withEvent(z.object({
          type: z.literal("snapshot"),
          data: z.object({
            pixels: z.string()
          }),
          version: z.optional(kVersion)
        }), SNAPSHOT_EVENT),
        ...["command", "correction"].flatMap((type) => command.variants.map(
          ({ event, schema }) => withEvent(z.object({
            type: z.literal(type),
            data: schema,
            version: z.optional(kVersion)
          }), event)
        )),
        withEvent(z.object({
          type: z.literal("catch-up"),
          data: z.array(z.union(command.variants.map(({ schema }) => schema))),
          version: kVersion
        }), CATCH_UP_EVENT)
      ]),
      {
        discriminator: "type"
      }
    )
  };
}

export function strokeCommand(
  variant: number,
  seq = 1,
  clientId = "author",
  points = kStrokePoints
): BenchCommand {
  return {
    action: actionName(variant),
    clientId,
    seq,
    timestamp: 1_700_000_000_000,
    color: 0xff8800ff,
    xy: Array.from({ length: points }, (_, index) => index * 3)
  };
}

export function createSnapshot(
  bytes: number
): BenchSnapshot {
  const random = mulberry32(bytes);
  let pixels = "";
  for (let index = 0; index < bytes; index++) {
    pixels += kAlphabet[Math.floor(random() * kAlphabet.length)];
  }

  return { pixels };
}

export function cursorPatch(
  step: number
): Record<string, unknown> {
  return {
    [PRESENCE_KEY]: {
      x: step % 512,
      y: (step * 7) % 512
    }
  };
}

export function createIdentity(
  subject: string,
  role = "editor"
): PeerIdentity {
  return {
    subject,
    role
  };
}

export const GATED_RIGHTS: RightsMap = {
  editor: {
    "pixel-art.*": "write"
  },
  viewer: {
    "pixel-art.join": "write",
    "pixel-art.*": "read"
  }
};

export function syncEnvelope(
  self: string,
  peers: number
): string {
  return JSON.stringify({
    room: ROOM_NAME,
    kind: "sync",
    self,
    rights: {},
    members: Array.from({ length: peers + 1 }, (_, index) => {
      return {
        clientId: index === 0 ? self : `peer-${index}`,
        role: "editor",
        profile: {},
        presence: {}
      };
    })
  });
}

type SocketListener = (event: ClientSocketEvent) => void;

export class BenchSocket implements ClientSocket {
  sent = 0;
  #listeners = new Map<ClientSocketEventType, SocketListener[]>();

  addEventListener(
    type: ClientSocketEventType,
    listener: SocketListener
  ): void {
    const listeners = this.#listeners.get(type) ?? [];
    listeners.push(listener);
    this.#listeners.set(type, listeners);
  }

  send(): void {
    this.sent++;
  }

  close(): void {
    this.#emit("close", { code: 1000 });
  }

  open(): void {
    this.#emit("open", {});
  }

  deliver(
    data: string
  ): void {
    this.#emit("message", { data });
  }

  #emit(
    type: ClientSocketEventType,
    event: ClientSocketEvent
  ): void {
    for (const listener of this.#listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

export class SinkHandle implements ClientConnection {
  readonly id: string;
  bytes = 0;
  messages = 0;

  constructor(
    id: string
  ) {
    this.id = id;
  }

  sendFrame(
    frame: Frame
  ): void {
    this.bytes += typeof frame === "string" ? frame.length : frame.byteLength;
    this.messages++;
  }

  close(): void {
    return;
  }
}

export interface EchoExtensionOptions {
  variants: number;
  roomId?: string;
  snapshotBytes?: number;
  replyTo?: "room" | "sender";
}

export class EchoExtension extends Extension<BenchCommand> {
  readonly id: string;
  readonly name = EXTENSION_NAME;
  readonly protocols: MessageProtocols;

  #snapshot: BenchSnapshot;
  #replyToSender: boolean;
  #version = 0;

  constructor(
    options: EchoExtensionOptions
  ) {
    super();
    this.id = options.roomId ?? ROOM_NAME;
    this.protocols = benchProtocols(options.variants);
    this.#snapshot = createSnapshot(options.snapshotBytes ?? 64);
    this.#replyToSender = options.replyTo === "sender";
  }

  override onClientConnect(
    client: ClientHandle,
    _peer: RoomPeer
  ): void {
    client.send({
      type: "snapshot",
      data: this.#snapshot,
      version: this.#version
    });
  }

  override onMessage(
    clientId: string,
    message: BenchCommand,
    context: RoomContext
  ): void {
    this.#version++;
    const echo = {
      type: "command",
      data: {
        ...message,
        clientId
      },
      version: this.#version
    };
    if (this.#replyToSender) {
      context.room.sendTo(clientId, echo);
    }
    else {
      context.room.broadcast(echo);
    }
  }

  override onResync(
    clientId: string,
    context: RoomContext
  ): void {
    context.room.sendTo(clientId, {
      type: "snapshot",
      data: this.#snapshot,
      version: this.#version
    });
  }
}
