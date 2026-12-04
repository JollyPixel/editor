// Import Third-party Dependencies
import type * as network from "@jolly-pixel/network";
import type { AssetRoomNotice } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import type {
  SceneCommand,
  SceneSnapshot
} from "../model/types.ts";

export type SceneNetworkCommand = SceneCommand & network.NetworkCommandHeader;

export type SceneServerMessage = network.NetworkServerMessage<
  SceneNetworkCommand,
  SceneSnapshot,
  AssetRoomNotice
>;

export type SceneRoom = network.Room<
  SceneNetworkCommand,
  SceneServerMessage
>;
