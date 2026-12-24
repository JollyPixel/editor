// Import Third-party Dependencies
import {
  packVoxel,
  VOXEL_ABSENT,
  VoxelPatchBuilder,
  type PackedVoxel,
  type VoxelPatch
} from "@jolly-pixel/voxel.renderer";

// CONSTANTS
const kCellStride = 5;
const kPartnerStride = 3;

export function flatPatch(
  cells: readonly number[],
  partners: readonly number[] = []
): VoxelPatch {
  const partnerOf = new Map<number, PackedVoxel>();
  for (let index = 0; index < partners.length; index += kPartnerStride) {
    partnerOf.set(partners[index], packVoxel(partners[index + 1], partners[index + 2]));
  }

  const patch = new VoxelPatchBuilder();
  for (let offset = 0; offset < cells.length; offset += kCellStride) {
    const [x, y, z, blockId, transform] = cells.slice(offset, offset + kCellStride);
    patch.push(
      { x, y, z },
      blockId === 0 ? VOXEL_ABSENT : packVoxel(blockId, transform),
      partnerOf.get(offset / kCellStride)
    );
  }

  return patch.toPatch();
}
