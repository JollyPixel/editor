// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED
} from "../model/events/AssetEvents.ts";
import type { AssetKindHandler } from "../model/kinds/AssetKindHandler.ts";
import type {
  AssetCommandHeader,
  AssetLiveProtocol
} from "../model/kinds/AssetLiveProtocol.ts";
import { foldAssetEvent } from "../model/kinds/foldAssetEvent.ts";
import { roomBinding } from "./roomBinding.ts";

// CONSTANTS
const kAssetId = "asset-1";

export class FoldedAsset<
  TState,
  TCommand extends AssetCommandHeader,
  TRelay extends object = never
> {
  readonly handler: AssetKindHandler<TState, TCommand, TRelay>;
  readonly state: TState;

  constructor(
    handler: AssetKindHandler<TState, TCommand, TRelay>
  ) {
    this.handler = handler;
    this.state = handler.create(kAssetId);
  }

  fold(
    event: EventStore.Event
  ): this {
    foldAssetEvent(this.handler, this.state, event);

    return this;
  }

  load(
    data: Uint8Array
  ): this {
    return this.#record(ASSET_CREATED, {
      path: kAssetId,
      kind: this.handler.kind,
      hash: "h1",
      size: data.byteLength,
      content: { type: "inline", data }
    });
  }

  delete(): this {
    return this.#record(ASSET_DELETED, {
      path: kAssetId,
      kind: this.handler.kind
    });
  }

  command(
    stored: unknown
  ): this {
    const { kind, commands } = this.handler;
    if (commands === undefined) {
      throw new TypeError(`Asset kind "${kind}" has no commands.`);
    }

    return this.#record(commands.eventType, stored);
  }

  live(): AssetLiveProtocol<TCommand, TRelay> {
    const { kind, commands } = this.handler;
    if (commands?.live === undefined) {
      throw new TypeError(`Asset kind "${kind}" has no live commands.`);
    }

    return commands.live(roomBinding({ kind, state: this.state }));
  }

  async reloaded(): Promise<FoldedAsset<TState, TCommand, TRelay>> {
    return new FoldedAsset(this.handler)
      .load(await this.handler.serialize(this.state));
  }

  #record(
    eventType: string,
    eventData: unknown
  ): this {
    return this.fold({
      eventId: 1,
      assetType: this.handler.kind,
      assetId: kAssetId,
      eventType,
      eventData,
      eventVersion: 1,
      actor: { type: "user", id: "u1" },
      createdAt: ""
    });
  }
}
