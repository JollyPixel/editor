// Import Third-party Dependencies
import type {
  VoxelModelRoom,
  VoxelModelServerMessage
} from "@jolly-pixel/asset.voxel-model/client";
import { FakeRoom } from "@jolly-pixel/network/testing";

export function createRoom() {
  return new FakeRoom<
    Parameters<VoxelModelRoom["send"]>[0],
    VoxelModelServerMessage
  >();
}
