// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import {
  describeErrors,
  MessageParser,
  type NetworkCommandHeader,
  type RoomContext
} from "@jolly-pixel/network";

// Import Internal Dependencies
import type { AssetKindHandler } from "../model/kinds/AssetKindHandler.ts";
import type { AssetCommandHeader } from "../model/kinds/AssetLiveProtocol.ts";
import { foldAssetEvent } from "../model/kinds/foldAssetEvent.ts";
import { AssetRoomExtension } from "../live/room/AssetRoomExtension.ts";
import { AssetRoomProtocols } from "../live/room/AssetRoomProtocols.ts";
import type { AssetServerMessage } from "./MockAssetRoom.ts";
import {
  roomBinding,
  type RoomBindingOptions
} from "./roomBinding.ts";

export type LiveAssetRoomOptions = Pick<
  RoomBindingOptions<unknown>,
  "path" | "files"
>;

export type SentCommandHeader = Partial<Omit<NetworkCommandHeader, "clientId">>;

// CONSTANTS
const kAssetId = "asset-1";

export class LiveAssetRoom<
  TState,
  TCommand extends AssetCommandHeader,
  TRelay extends object = never
> {
  readonly state: TState;
  readonly extension: AssetRoomExtension<TCommand, TRelay>;

  #inbound: MessageParser<TCommand | TRelay>;
  #outbound: MessageParser<AssetServerMessage<TCommand, unknown>>;
  #inboxes = new Map<string, unknown[]>();
  #seq = 0;
  #context: RoomContext = {
    room: {
      broadcast: (payload) => {
        for (const inbox of this.#inboxes.values()) {
          inbox.push(payload);
        }
      },
      sendTo: (clientId, payload) => {
        this.#inboxes.get(clientId)?.push(payload);
      }
    },
    identity: {
      subject: "subject",
      role: "default"
    }
  };

  constructor(
    handler: AssetKindHandler<TState, TCommand, TRelay>,
    options: LiveAssetRoomOptions = {}
  ) {
    const { commands } = handler;
    if (commands?.live === undefined) {
      throw new TypeError(`Asset kind "${handler.kind}" has no live commands.`);
    }

    this.state = handler.create(kAssetId);
    const store = EventStore.persistence.memory();
    let version: number | undefined;
    store.subscribe((event) => {
      version = event.eventVersion;
      foldAssetEvent(handler, this.state, event);
    });
    const binding = roomBinding({
      kind: handler.kind,
      state: this.state,
      assetId: kAssetId,
      version: () => version,
      path: options.path,
      files: options.files
    });
    const live = commands.live(binding);
    const protocols = AssetRoomProtocols
      .compile(commands)
      .withSnapshot(live.snapshotSchema, live.parts?.schema);
    this.#inbound = MessageParser.fromProtocol(protocols.inbound);
    this.#outbound = MessageParser.fromProtocol(protocols.outbound);
    this.extension = new AssetRoomExtension(
      binding,
      commands,
      live,
      store.writer,
      { parts: handler.parts }
    );
  }

  connect(
    clientId: string
  ): Promise<void> {
    const inbox: unknown[] = [];
    this.#inboxes.set(clientId, inbox);

    return this.extension.onClientConnect(
      {
        id: clientId,
        send: (payload) => inbox.push(payload)
      },
      {
        clientId,
        identity: this.#context.identity,
        profile: {},
        presence: {}
      },
      this.#context
    );
  }

  async receive(
    clientId: string,
    payload: unknown
  ): Promise<void> {
    const parsed = this.#inbound.parse(payload);
    if (parsed.err) {
      throw new TypeError(
        `Message from "${clientId}" does not parse: ${describeErrors(parsed.val)}`
      );
    }

    await this.extension.onMessage(clientId, parsed.val.message, this.#context);
  }

  send(
    clientId: string,
    command: object,
    header: SentCommandHeader = {}
  ): Promise<void> {
    this.#seq++;

    return this.receive(clientId, {
      ...command,
      clientId,
      seq: this.#seq,
      timestamp: this.#seq,
      ...header
    });
  }

  resync(
    clientId: string
  ): Promise<void> {
    return this.extension.onResync(clientId, this.#context);
  }

  take<TSnapshot = unknown>(
    clientId: string
  ): AssetServerMessage<TCommand, TSnapshot>[] {
    const parser = this.#outbound as MessageParser<
      AssetServerMessage<TCommand, TSnapshot>
    >;
    const payloads = this.#inboxes.get(clientId)?.splice(0) ?? [];

    return payloads.map((payload) => {
      const parsed = parser.parse(payload);
      if (parsed.err) {
        throw new TypeError(
          `The room sent a message that does not parse: ${describeErrors(parsed.val)}`
        );
      }

      return parsed.val.message;
    });
  }
}
