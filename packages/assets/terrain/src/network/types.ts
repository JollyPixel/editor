// Import Third-party Dependencies
import type * as network from "@jolly-pixel/network";
import type {
  AssetPartsRequest,
  AssetRoomNotice,
  AssetRoomPartsMessage
} from "@jolly-pixel/asset-server";
import type { TerrainManifest } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { TerrainCommand } from "../model/types.ts";

export type TerrainNetworkCommand = TerrainCommand & network.NetworkCommandHeader;

export type TerrainNotice = AssetRoomNotice | AssetRoomPartsMessage;

export type TerrainServerMessage = network.NetworkServerMessage<
  TerrainNetworkCommand,
  TerrainManifest,
  TerrainNotice
>;

export type TerrainRoom = network.Room<
  TerrainNetworkCommand | AssetPartsRequest,
  TerrainServerMessage
>;
