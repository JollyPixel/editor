// Import Third-party Dependencies
import type { NetworkServerMessage } from "@jolly-pixel/network";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import type { AssetRoomNotice } from "../live/room/messages.ts";

export type AssetServerMessage<TCommand, TSnapshot> = NetworkServerMessage<
  TCommand,
  TSnapshot,
  AssetRoomNotice
>;

export type MockAssetRoom<TCommand, TSnapshot> = FakeRoom<
  TCommand,
  AssetServerMessage<TCommand, TSnapshot>
>;

export function mockAssetRoom<TCommand, TSnapshot>(
  clientId = "client-A"
): MockAssetRoom<TCommand, TSnapshot> {
  return new FakeRoom({
    id: "asset-room",
    clientId
  });
}
