// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED,
  foldAssetEvent,
  type AssetCommandHeader,
  type AssetKindHandler,
  type AssetLiveProtocol
} from "@jolly-pixel/asset-server";
import { roomBinding } from "@jolly-pixel/asset-server/testing";
import type * as EventStore from "@jolly-pixel/event-store";

export class FoldedAsset<TState, TCommand extends AssetCommandHeader> {
  readonly handler: AssetKindHandler<TState, TCommand>;
  readonly state: TState;

  constructor(
    handler: AssetKindHandler<TState, TCommand>
  ) {
    this.handler = handler;
    this.state = handler.create("asset-1");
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
      path: "maps/asset.json",
      kind: this.handler.kind,
      hash: "h1",
      size: data.byteLength,
      content: { type: "inline", data }
    });
  }

  delete(): this {
    return this.#record(ASSET_DELETED, {
      path: "maps/asset.json",
      kind: this.handler.kind
    });
  }

  command(
    stored: unknown
  ): this {
    assert.ok(this.handler.commands);

    return this.#record(this.handler.commands.eventType, stored);
  }

  live(): AssetLiveProtocol<TCommand> {
    const { kind, commands } = this.handler;
    assert.ok(commands?.live);

    return commands.live(roomBinding({ kind, state: this.state }));
  }

  async reloaded(): Promise<FoldedAsset<TState, TCommand>> {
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
      assetId: "asset-1",
      eventType,
      eventData,
      eventVersion: 1,
      actor: { type: "user", id: "u1" },
      createdAt: ""
    });
  }
}
