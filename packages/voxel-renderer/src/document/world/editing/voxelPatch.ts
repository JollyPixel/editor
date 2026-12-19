// Import Internal Dependencies
import { isAir } from "../../blocks/BlockId.ts";
import {
  packVoxel,
  VOXEL_ABSENT,
  type PackedVoxel
} from "../storage/packedVoxel.ts";
import type { VoxelCoord } from "../types.ts";

// CONSTANTS
const kPartnerStride = 2;

export const VOXEL_PATCH_STRIDE = 4;

export const VOXEL_PATCH_PALETTE_STRIDE = 2;

export interface VoxelPatch {
  /**
   * Distinct voxels of the patch, `VOXEL_PATCH_PALETTE_STRIDE` numbers per
   * entry: `blockId, transform`. Block `0` is air.
   */
  palette: number[];
  /**
   * `VOXEL_PATCH_STRIDE` numbers per cell: `dx, dy, dz, entry`. The offsets
   * are relative to the previous cell, the first one to the origin, and
   * `entry` indexes `palette`.
   */
  cells: number[];
  /**
   * Second shape of each merged cell, two numbers per entry: `cell, entry`,
   * where `cell` indexes a non-air cell of `cells` and `entry` indexes
   * `palette`. Omitted when no cell is merged.
   */
  partners?: number[];
}

export interface VoxelPatchWrite {
  readonly position: VoxelCoord;
  /**
   * `VOXEL_ABSENT` when the cell is cleared.
   */
  readonly packed: PackedVoxel;
  /**
   * `VOXEL_ABSENT` unless the cell is merged.
   */
  readonly partner: PackedVoxel;
}

export function voxelPatchCellCount(
  patch: VoxelPatch
): number {
  return patch.cells.length / VOXEL_PATCH_STRIDE;
}

export function assertVoxelPatch(
  patch: VoxelPatch
): void {
  const { palette, cells, partners = [] } = patch;
  assertStride("palette", palette, VOXEL_PATCH_PALETTE_STRIDE);
  assertStride("cells", cells, VOXEL_PATCH_STRIDE);
  assertStride("partners", partners, kPartnerStride);

  const entryCount = palette.length / VOXEL_PATCH_PALETTE_STRIDE;
  for (
    let offset = VOXEL_PATCH_STRIDE - 1;
    offset < cells.length;
    offset += VOXEL_PATCH_STRIDE
  ) {
    assertPaletteEntry(cells[offset], entryCount);
  }

  const cellCount = cells.length / VOXEL_PATCH_STRIDE;
  for (
    let index = 0;
    index < partners.length;
    index += kPartnerStride
  ) {
    const cell = partners[index];
    if (
      !Number.isInteger(cell) ||
      cell < 0 ||
      cell >= cellCount ||
      isAir(palette[
        cells[(cell * VOXEL_PATCH_STRIDE) + 3] * VOXEL_PATCH_PALETTE_STRIDE
      ])
    ) {
      throw new RangeError(
        `Voxel patch partner targets cell ${cell}, which writes no voxel.`
      );
    }
    assertPaletteEntry(partners[index + 1], entryCount);
  }
}

export class VoxelPatchCursor implements VoxelCoord {
  x = 0;
  y = 0;
  z = 0;
  packed: PackedVoxel = VOXEL_ABSENT;
  partner: PackedVoxel = VOXEL_ABSENT;
  cell = -1;

  #cells: readonly number[];
  #palette: PackedVoxel[] = [];
  #partners: Int32Array | null = null;

  constructor(
    patch: VoxelPatch
  ) {
    const { palette, cells, partners = [] } = patch;
    this.#cells = cells;
    for (
      let offset = 0;
      offset < palette.length;
      offset += VOXEL_PATCH_PALETTE_STRIDE
    ) {
      const blockId = palette[offset];
      this.#palette.push(
        isAir(blockId) ? VOXEL_ABSENT : packVoxel(blockId, palette[offset + 1])
      );
    }
    if (partners.length > 0) {
      this.#partners = new Int32Array(cells.length / VOXEL_PATCH_STRIDE)
        .fill(VOXEL_ABSENT);
      for (
        let index = 0;
        index < partners.length;
        index += kPartnerStride
      ) {
        this.#partners[partners[index]] = this.#palette[partners[index + 1]];
      }
    }
  }

  advance(): boolean {
    const offset = (this.cell + 1) * VOXEL_PATCH_STRIDE;
    const cells = this.#cells;
    if (offset >= cells.length) {
      return false;
    }

    this.cell++;
    this.x += cells[offset];
    this.y += cells[offset + 1];
    this.z += cells[offset + 2];
    this.packed = this.#palette[cells[offset + 3]];
    this.partner = this.#partners === null ?
      VOXEL_ABSENT :
      this.#partners[this.cell];

    return true;
  }
}

export function* voxelPatchWrites(
  patch: VoxelPatch
): IterableIterator<VoxelPatchWrite> {
  const cursor = new VoxelPatchCursor(patch);
  while (cursor.advance()) {
    const { x, y, z, packed, partner } = cursor;
    yield {
      position: { x, y, z },
      packed,
      partner
    };
  }
}

export function* voxelPatchPositions(
  patch: VoxelPatch
): IterableIterator<VoxelCoord> {
  const cursor = new VoxelPatchCursor(patch);
  while (cursor.advance()) {
    const { x, y, z } = cursor;
    yield { x, y, z };
  }
}

export function assembleVoxelPatch(
  palette: number[],
  cells: number[],
  partners: number[]
): VoxelPatch {
  return partners.length === 0 ?
    {
      palette,
      cells
    } :
    {
      palette,
      cells,
      partners
    };
}

export function truncatedVoxelPatch(
  patch: VoxelPatch,
  cellCount: number
): VoxelPatch {
  const { palette, cells, partners = [] } = patch;
  const kept: number[] = [];
  for (
    let index = 0;
    index < partners.length;
    index += kPartnerStride
  ) {
    if (partners[index] < cellCount) {
      kept.push(partners[index], partners[index + 1]);
    }
  }

  return assembleVoxelPatch(
    [...palette],
    cells.slice(0, cellCount * VOXEL_PATCH_STRIDE),
    kept
  );
}

function assertStride(
  field: string,
  values: readonly number[],
  stride: number
): void {
  if (values.length % stride !== 0) {
    throw new RangeError(
      `Voxel patch ${field} length ${values.length} is not a multiple of ` +
      `${stride}.`
    );
  }
}

function assertPaletteEntry(
  entry: number,
  entryCount: number
): void {
  if (!Number.isInteger(entry) || entry < 0 || entry >= entryCount) {
    throw new RangeError(
      `Voxel patch palette has no entry ${entry}.`
    );
  }
}
