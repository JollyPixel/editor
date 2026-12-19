// Import Third-party Dependencies
import type { Vector3Like } from "three";

// Import Internal Dependencies
import { AIR_BLOCK_ID } from "../../blocks/BlockId.ts";
import {
  voxelBlockId,
  voxelTransform,
  VOXEL_ABSENT,
  type PackedVoxel
} from "../storage/packedVoxel.ts";
import {
  assembleVoxelPatch,
  voxelPatchWrites,
  VOXEL_PATCH_PALETTE_STRIDE,
  VOXEL_PATCH_STRIDE,
  type VoxelPatch
} from "./voxelPatch.ts";
import type { VoxelCellChange } from "../types.ts";

export class VoxelPatchBuilder {
  #palette: number[] = [];
  #entries = new Map<PackedVoxel, number>();
  #cells: number[] = [];
  #partners: number[] = [];
  #x = 0;
  #y = 0;
  #z = 0;
  #lastPacked: PackedVoxel | null = null;
  #lastEntry = 0;

  get cellCount(): number {
    return this.#cells.length / VOXEL_PATCH_STRIDE;
  }

  push(
    position: Vector3Like,
    packed: PackedVoxel,
    partner: PackedVoxel = VOXEL_ABSENT
  ): this {
    const { x, y, z } = position;
    const cell = this.cellCount;
    this.#cells.push(
      x - this.#x,
      y - this.#y,
      z - this.#z,
      this.#entry(packed)
    );
    this.#x = x;
    this.#y = y;
    this.#z = z;
    if (packed !== VOXEL_ABSENT && partner !== VOXEL_ABSENT) {
      this.#partners.push(cell, this.#entry(partner));
    }

    return this;
  }

  toPatch(): VoxelPatch {
    return assembleVoxelPatch(this.#palette, this.#cells, this.#partners);
  }

  #entry(
    packed: PackedVoxel
  ): number {
    if (packed === this.#lastPacked) {
      return this.#lastEntry;
    }

    let entry = this.#entries.get(packed);
    if (entry === undefined) {
      entry = this.#palette.length / VOXEL_PATCH_PALETTE_STRIDE;
      this.#entries.set(packed, entry);
      if (packed === VOXEL_ABSENT) {
        this.#palette.push(AIR_BLOCK_ID, 0);
      }
      else {
        this.#palette.push(voxelBlockId(packed), voxelTransform(packed));
      }
    }
    this.#lastPacked = packed;
    this.#lastEntry = entry;

    return entry;
  }
}

export function pickVoxelPatch(
  patch: VoxelPatch,
  cellIndices: Iterable<number>
): VoxelPatch {
  const writes = Array.from(voxelPatchWrites(patch));
  const picked = new VoxelPatchBuilder();
  for (const cell of cellIndices) {
    const { position, packed, partner } = writes[cell];
    picked.push(position, packed, partner);
  }

  return picked.toPatch();
}

export function voxelPatchesRestoring(
  changes: readonly VoxelCellChange[],
  side: "before" | "after"
): Map<string, VoxelPatch> {
  const ordered = side === "before" ? changes.toReversed() : changes;
  const builders = new Map<string, VoxelPatchBuilder>();
  for (const change of ordered) {
    let builder = builders.get(change.layerId);
    if (builder === undefined) {
      builder = new VoxelPatchBuilder();
      builders.set(change.layerId, builder);
    }
    if (side === "before") {
      builder.push(change.position, change.before, change.beforePartner);
    }
    else {
      builder.push(change.position, change.after, change.afterPartner);
    }
  }

  return new Map(
    Array.from(builders, ([layerId, builder]) => [layerId, builder.toPatch()])
  );
}
