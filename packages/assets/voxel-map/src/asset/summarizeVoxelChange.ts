// Import Third-party Dependencies
import {
  VOXEL_ABSENT,
  type VoxelLayer,
  type VoxelWorld
} from "@jolly-pixel/voxel.renderer";

interface VoxelChangeCounts {
  placed: number;
  removed: number;
  replaced: number;
}

export function summarizeVoxelChange(
  before: VoxelWorld,
  after: VoxelWorld
): string | null {
  const counts: VoxelChangeCounts = {
    placed: 0,
    removed: 0,
    replaced: 0
  };
  for (const layer of after.layers()) {
    compareLayers(before.findLayerById(layer.id), layer, counts);
  }
  for (const layer of before.layers()) {
    if (after.findLayerById(layer.id) === undefined) {
      compareLayers(layer, undefined, counts);
    }
  }

  const parts = (["placed", "removed", "replaced"] as const)
    .filter((key) => counts[key] > 0)
    .map((key) => `${counts[key]} ${key}`);

  return parts.length === 0 ? null : `blocks ${parts.join(", ")}`;
}

function compareLayers(
  before: VoxelLayer | undefined,
  after: VoxelLayer | undefined,
  counts: VoxelChangeCounts
): void {
  for (const [x, y, z, packed] of after?.localVoxels() ?? []) {
    const previous = before?.packedAt(before.localToWorld({ x, y, z })) ??
      VOXEL_ABSENT;
    if (previous === VOXEL_ABSENT) {
      counts.placed++;
    }
    else if (previous !== packed) {
      counts.replaced++;
    }
  }
  for (const [x, y, z] of before?.localVoxels() ?? []) {
    const next = after?.packedAt(after.localToWorld({ x, y, z })) ??
      VOXEL_ABSENT;
    if (next === VOXEL_ABSENT) {
      counts.removed++;
    }
  }
}
