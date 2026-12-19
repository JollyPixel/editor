// Import Internal Dependencies
import {
  packVoxel,
  voxelBlockId,
  voxelPatchWrites,
  voxelTransform,
  VOXEL_ABSENT,
  VoxelPatchBuilder,
  type PackedVoxel,
  type VoxelPatch
} from "../../src/document/world/index.ts";

// CONSTANTS
const kCellStride = 5;
const kPartnerStride = 3;

export interface PatchEntry {
  x: number;
  y: number;
  z: number;
  blockId: number;
  transform: number;
}

export function flatPatch(
  cells: readonly number[],
  partners: readonly number[] = []
): VoxelPatch {
  const partnerOf = new Map<number, PackedVoxel>();
  for (let index = 0; index < partners.length; index += kPartnerStride) {
    partnerOf.set(
      partners[index],
      packVoxel(partners[index + 1], partners[index + 2])
    );
  }

  const patch = new VoxelPatchBuilder();
  for (let offset = 0; offset < cells.length; offset += kCellStride) {
    const blockId = cells[offset + 3];
    patch.push(
      {
        x: cells[offset],
        y: cells[offset + 1],
        z: cells[offset + 2]
      },
      blockId === 0 ? VOXEL_ABSENT : packVoxel(blockId, cells[offset + 4]),
      partnerOf.get(offset / kCellStride)
    );
  }

  return patch.toPatch();
}

export function patchCells(
  patch: VoxelPatch
): number[] {
  return Array.from(voxelPatchWrites(patch)).flatMap(
    ({ position, packed }) => [
      position.x,
      position.y,
      position.z,
      ...blockAndTransform(packed)
    ]
  );
}

export function patchEntries(
  patch: VoxelPatch
): PatchEntry[] {
  return Array.from(voxelPatchWrites(patch), ({ position, packed }) => {
    const [blockId, transform] = blockAndTransform(packed);

    return {
      ...position,
      blockId,
      transform
    };
  });
}

export function patchPartners(
  patch: VoxelPatch
): number[] {
  return Array.from(voxelPatchWrites(patch)).flatMap(
    ({ partner }, cell) => (partner === VOXEL_ABSENT ?
      [] :
      [cell, ...blockAndTransform(partner)])
  );
}

function blockAndTransform(
  packed: PackedVoxel
): [number, number] {
  return packed === VOXEL_ABSENT ?
    [0, 0] :
    [voxelBlockId(packed), voxelTransform(packed)];
}
