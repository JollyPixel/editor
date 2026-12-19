// Import Third-party Dependencies
import {
  mergedCell,
  packVoxel,
  VOXEL_ABSENT,
  VoxelPatchBuilder,
  VoxelTransform,
  type PackedVoxel,
  type VoxelCell,
  type VoxelCoord,
  type VoxelLayer,
  type VoxelPatch,
  type VoxelTransformOptions,
  type VoxelWorldCommandTarget
} from "@jolly-pixel/voxel.renderer";

// CONSTANTS
const kLegacyCellStride = 5;
const kLegacyPartnerStride = 3;

interface LegacyCellEntry extends VoxelTransformOptions {
  position: VoxelCoord;
  blockId?: number;
  merge?: boolean;
}

interface LegacyFlatPatch {
  cells: number[];
  partners?: number[];
}

type LegacyVoxelCommand =
  | {
    action: "voxel-set" | "voxel-removed";
    layerId: string;
    metadata: LegacyCellEntry;
  }
  | {
    action: "voxels-set" | "voxels-removed";
    layerId: string;
    metadata: { entries: LegacyCellEntry[]; };
  }
  | {
    action: "voxels-patched";
    layerId: string;
    metadata: LegacyFlatPatch;
  }
  | {
    action: "position-updated";
    layerId: string;
    metadata: { delta: VoxelCoord; };
  };

export function upcastVoxelCommand(
  stored: unknown,
  state?: VoxelWorldCommandTarget
): unknown {
  if (!isLegacyVoxelCommand(stored)) {
    return stored;
  }

  switch (stored.action) {
    case "position-updated": {
      const layer = state?.world.findLayerById(stored.layerId);
      if (layer === undefined) {
        return null;
      }

      const { delta } = stored.metadata;
      const { x, y, z } = layer.position;

      return {
        ...stored,
        metadata: {
          position: {
            x: x + delta.x,
            y: y + delta.y,
            z: z + delta.z
          }
        }
      };
    }
    case "voxels-patched":
      return patched(stored, upcastFlatPatch(stored.metadata));
    case "voxel-set":
    case "voxel-removed":
      return upcastCellEntries(stored, [stored.metadata], state);
    default:
      return upcastCellEntries(stored, stored.metadata.entries, state);
  }
}

function isLegacyVoxelCommand(
  stored: unknown
): stored is LegacyVoxelCommand {
  if (
    typeof stored !== "object" ||
    stored === null ||
    !("action" in stored) ||
    typeof stored.action !== "string" ||
    !("metadata" in stored) ||
    typeof stored.metadata !== "object" ||
    stored.metadata === null
  ) {
    return false;
  }

  const { action, metadata } = stored;
  switch (action) {
    case "voxel-set":
    case "voxel-removed":
      return "position" in metadata;
    case "voxels-set":
    case "voxels-removed":
      return "entries" in metadata && Array.isArray(metadata.entries);
    case "voxels-patched":
      return !("palette" in metadata) &&
        "cells" in metadata &&
        Array.isArray(metadata.cells);
    case "position-updated":
      return "delta" in metadata;
    default:
      return false;
  }
}

function upcastCellEntries(
  stored: LegacyVoxelCommand,
  entries: readonly LegacyCellEntry[],
  state: VoxelWorldCommandTarget | undefined
): unknown {
  const merging = entries.some((entry) => entry.merge === true);
  if (merging && state === undefined) {
    return null;
  }

  const layer = state?.world.findLayerById(stored.layerId);
  const written = new Map<string, VoxelCell>();
  const patch = new VoxelPatchBuilder();
  for (const entry of entries) {
    const { position, blockId = 0 } = entry;
    const key = `${position.x},${position.y},${position.z}`;
    const packed = blockId === 0 ?
      VOXEL_ABSENT :
      packVoxel(blockId, VoxelTransform.pack(entry));
    const cell = entry.merge === true ?
      mergedCell(written.get(key) ?? cellAt(layer, position), packed) :
      {
        packed,
        partner: VOXEL_ABSENT
      };
    patch.push(position, cell.packed, cell.partner);
    written.set(key, cell);
  }

  return patched(stored, patch.toPatch());
}

function cellAt(
  layer: VoxelLayer | undefined,
  position: VoxelCoord
): VoxelCell {
  return {
    packed: layer?.packedAt(position) ?? VOXEL_ABSENT,
    partner: layer?.partnerAt(position) ?? VOXEL_ABSENT
  };
}

function upcastFlatPatch(
  flat: LegacyFlatPatch
): VoxelPatch {
  const { cells, partners = [] } = flat;
  const partnerOf = new Map<number, PackedVoxel>();
  for (let index = 0; index < partners.length; index += kLegacyPartnerStride) {
    partnerOf.set(
      partners[index],
      packVoxel(partners[index + 1], partners[index + 2])
    );
  }

  const patch = new VoxelPatchBuilder();
  for (let offset = 0; offset < cells.length; offset += kLegacyCellStride) {
    const blockId = cells[offset + 3];
    patch.push(
      {
        x: cells[offset],
        y: cells[offset + 1],
        z: cells[offset + 2]
      },
      blockId === 0 ? VOXEL_ABSENT : packVoxel(blockId, cells[offset + 4]),
      partnerOf.get(offset / kLegacyCellStride)
    );
  }

  return patch.toPatch();
}

function patched(
  stored: LegacyVoxelCommand,
  patch: VoxelPatch
): unknown {
  return {
    ...stored,
    action: "voxels-patched",
    metadata: patch
  };
}
