// Import Internal Dependencies
import {
  VOXEL_WORLD_VERSION,
  type VoxelLayerJSON,
  type VoxelWorldJSON
} from "../../src/document/serialization/index.ts";

export function makeWorldDocument(
  fields: Partial<VoxelWorldJSON> = {}
): VoxelWorldJSON {
  return {
    version: VOXEL_WORLD_VERSION,
    chunkSize: 16,
    blocksets: [],
    layers: [],
    ...fields
  };
}

export function makeLayerDocument(
  fields: Partial<VoxelLayerJSON> = {}
): VoxelLayerJSON {
  return {
    id: "l1",
    name: "Ground",
    visible: true,
    rank: "V",
    palette: [{ block: 1, transform: 0 }],
    chunks: [],
    ...fields
  };
}
