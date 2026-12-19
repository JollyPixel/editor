// Import Third-party Dependencies
import type * as network from "@jolly-pixel/network";

// Import Internal Dependencies
import type { AssetParts } from "../../model/kinds/AssetKindHandler.ts";
import type {
  AssetCommandHeader,
  AssetLiveParts
} from "../../model/kinds/AssetLiveProtocol.ts";
import {
  ASSET_ROOM_MAX_SUBSCRIBED_PARTS,
  ASSET_ROOM_PARTS,
  ASSET_ROOM_REJECTED,
  ASSET_ROOM_SUBSCRIBE_PARTS,
  type AssetPartsRequest,
  type AssetRoomPartsMessage,
  type AssetRoomRejectedMessage
} from "./messages.ts";

export type Send = network.ClientHandle["send"];

export interface PartSubscriptionsOptions<
  TCommand extends AssetCommandHeader
> {
  readonly parts: AssetParts<unknown, TCommand>;
  readonly live: AssetLiveParts<TCommand>;
  readonly members: ReadonlySet<string>;
  readonly version: () => number | undefined;
  readonly partsOnJoin: readonly string[];
  readonly commandSendOptions: network.SendOptions;
}

export class PartSubscriptions<
  TCommand extends AssetCommandHeader = AssetCommandHeader
> {
  #parts: AssetParts<unknown, TCommand>;
  #live: AssetLiveParts<TCommand>;
  #sendOptions: network.SendOptions;
  #members: ReadonlySet<string>;
  #version: () => number | undefined;
  #partsOnJoin: readonly string[];
  #commandSendOptions: network.SendOptions;
  #subscribed = new Map<string, Set<string>>();

  constructor(
    options: PartSubscriptionsOptions<TCommand>
  ) {
    this.#parts = options.parts;
    this.#live = options.live;
    this.#sendOptions = {
      compress: options.live.compress === true
    };
    this.#members = options.members;
    this.#version = options.version;
    this.#partsOnJoin = options.partsOnJoin;
    this.#commandSendOptions = options.commandSendOptions;
  }

  join(
    clientId: string,
    send: Send
  ): void {
    if (this.#partsOnJoin.length === 0) {
      return;
    }

    this.#subscribed.set(clientId, new Set(this.#partsOnJoin));
    send(this.#message(this.#partsOnJoin), this.#sendOptions);
  }

  leave(
    clientId: string
  ): void {
    this.#subscribed.delete(clientId);
  }

  request(
    clientId: string,
    request: AssetPartsRequest,
    send: Send
  ): void {
    const subscribed = this.#subscribed.get(clientId) ?? new Set<string>();
    if (request.action !== ASSET_ROOM_SUBSCRIBE_PARTS) {
      for (const partId of request.parts) {
        subscribed.delete(partId);
      }

      return;
    }

    const added = new Set(
      request.parts.filter((partId) => !subscribed.has(partId))
    );
    if (subscribed.size + added.size > ASSET_ROOM_MAX_SUBSCRIBED_PARTS) {
      send({
        type: ASSET_ROOM_REJECTED,
        reason: `a member subscribes to at most ${ASSET_ROOM_MAX_SUBSCRIBED_PARTS} parts`
      } satisfies AssetRoomRejectedMessage);

      return;
    }

    for (const partId of added) {
      subscribed.add(partId);
    }
    this.#subscribed.set(clientId, subscribed);
    send(this.#message(request.parts), this.#sendOptions);
  }

  resend(
    clientId: string,
    send: Send
  ): void {
    const subscribed = this.#subscribed.get(clientId);
    if (subscribed !== undefined && subscribed.size > 0) {
      send(this.#message(subscribed), this.#sendOptions);
    }
  }

  resendAll(
    room: network.RoomBroadcast
  ): void {
    for (const clientId of this.#subscribed.keys()) {
      this.resend(clientId, sender(room, clientId));
    }
  }

  broadcast(
    room: network.RoomBroadcast,
    authorId: string,
    command: TCommand,
    message: unknown,
    version: number
  ): void {
    const touched = [...this.#parts.touched(command)];
    const outside = this.#live.outside?.(command) ?? null;
    const outsideMessage = outside === null ?
      null :
      Object.freeze({
        type: "command",
        data: outside,
        version
      });
    for (const clientId of this.#members) {
      const subscribed = this.#subscribed.get(clientId);
      if (
        clientId === authorId ||
        touched.some((partId) => subscribed?.has(partId) === true)
      ) {
        room.sendTo(clientId, message, this.#commandSendOptions);
      }
      else if (outsideMessage !== null) {
        room.sendTo(clientId, outsideMessage, this.#commandSendOptions);
      }
    }
  }

  #message(
    partIds: Iterable<string>
  ): AssetRoomPartsMessage {
    return {
      type: ASSET_ROOM_PARTS,
      version: this.#version() ?? 0,
      parts: Object.fromEntries(Array.from(
        partIds,
        (partId) => [partId, this.#live.part(partId) ?? null]
      ))
    };
  }
}

export function sender(
  room: network.RoomBroadcast,
  clientId: string
): Send {
  return (message, options) => room.sendTo(clientId, message, options);
}
