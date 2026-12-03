// Import Internal Dependencies
import { VoxelStore } from "../../../document/world/storage/VoxelStore.ts";
import {
  VOXEL_ABSENT,
  type PackedVoxel
} from "../../../document/world/storage/packedVoxel.ts";
import type {
  MeshableChunk,
  MeshableLayer
} from "../types.ts";
import { CoarseCells } from "./CoarseCells.ts";

export interface CoarseVoxelChunkOptions {
  source: MeshableLayer;
  chunkSize: number;
  level: number;
  cx: number;
  cy: number;
  cz: number;
}

export class CoarseVoxelChunk implements MeshableChunk {
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly size: number;
  readonly shift: number;
  readonly mask: number;
  readonly scale: number;

  #region: SourceRegion;
  #store: VoxelStore | null = null;
  #cell: CoarseCells;
  #sampled = new Map<number, PackedVoxel>();

  constructor(
    options: CoarseVoxelChunkOptions
  ) {
    const { chunkSize, level, cx, cy, cz } = options;

    this.cx = cx;
    this.cy = cy;
    this.cz = cz;
    this.size = chunkSize;
    this.shift = Math.log2(chunkSize);
    this.mask = chunkSize - 1;
    this.scale = 2 ** level;
    this.#region = new SourceRegion(options);
    this.#cell = new CoarseCells(2, this.scale);
  }

  get sourced(): boolean {
    return this.#region.chunks.some((chunk) => chunk !== undefined);
  }

  get store(): VoxelStore {
    this.#store ??= this.#sample();

    return this.#store;
  }

  get voxelCount(): number {
    return this.store.size;
  }

  storedAt(
    lx: number,
    ly: number,
    lz: number
  ): PackedVoxel {
    const { shift } = this;
    const key = lx | (ly << shift) | (lz << (shift * 2));
    if (this.#store !== null) {
      return this.#store.get(key);
    }

    let packed = this.#sampled.get(key);
    if (packed === undefined) {
      packed = this.#sampleCell(lx, ly, lz);
      this.#sampled.set(key, packed);
    }

    return packed;
  }

  partnerAt(): PackedVoxel {
    return VOXEL_ABSENT;
  }

  mayContain(): boolean {
    return true;
  }

  #sample(): VoxelStore {
    const { size, shift, scale } = this;
    const region = this.#region;
    const levelShift = Math.log2(scale);
    const cellMask = scale - 1;
    const extent = size * scale;
    const plane = shift * 2;
    const ceiling = size * size * size;
    const cells = new CoarseCells(ceiling + (size * size), scale);

    region.chunks.forEach((chunk, index) => {
      if (chunk === undefined) {
        return;
      }

      const [offsetX, offsetY, offsetZ] = region.chunkOffset(index);
      const { keys, values, capacity } = chunk.store;
      const chunkShift = chunk.shift;
      const chunkMask = chunk.mask;
      for (let slot = 0; slot < capacity; slot++) {
        const key = keys[slot];
        if (key < 0) {
          continue;
        }

        const x = offsetX + (key & chunkMask);
        const y = offsetY + ((key >> chunkShift) & chunkMask);
        const z = offsetZ + (key >> (chunkShift * 2));
        if (
          x < 0 || y < -1 || z < 0 ||
          x >= extent || y >= extent + scale || z >= extent
        ) {
          continue;
        }

        const cx = x >> levelShift;
        const cz = z >> levelShift;
        const dx = x & cellMask;
        const dz = z & cellMask;
        if (y < 0) {
          cells.support(cellIndex(cx, 0, cz, shift), dx, dz);
          continue;
        }

        const cy = y >> levelShift;
        const dy = y & cellMask;
        cells.add(cellIndex(cx, cy, cz, shift), values[slot], dx, dy, dz);
        if (dy === cellMask && cy < size) {
          cells.support(cellIndex(cx, cy + 1, cz, shift), dx, dz);
        }
      }
    });

    const store = new VoxelStore();
    const mask = size - 1;
    for (let cell = 0; cell < ceiling; cell++) {
      const above = ((cell >> shift) & mask) < mask ?
        cell + (1 << shift) :
        ceiling + (cell & mask) + ((cell >> plane) << shift);
      const packed = cells.resolve(cell, above);
      if (packed !== VOXEL_ABSENT) {
        store.set(cell, packed);
      }
    }

    return store;
  }

  #sampleCell(
    lx: number,
    ly: number,
    lz: number
  ): PackedVoxel {
    const { scale } = this;
    const region = this.#region;
    const cell = this.#cell;
    cell.clear();

    const x = lx * scale;
    const y = ly * scale;
    const z = lz * scale;
    for (let dz = 0; dz < scale; dz++) {
      for (let dx = 0; dx < scale; dx++) {
        if (region.packedAt(x + dx, y - 1, z + dz) !== VOXEL_ABSENT) {
          cell.support(0, dx, dz);
        }
        for (let dy = 0; dy < scale * 2; dy++) {
          const packed = region.packedAt(x + dx, y + dy, z + dz);
          if (packed === VOXEL_ABSENT) {
            continue;
          }

          const upper = dy >= scale ? 1 : 0;
          cell.add(upper, packed, dx, dy - (upper * scale), dz);
          if (dy === scale - 1) {
            cell.support(1, dx, dz);
          }
        }
      }
    }

    return cell.resolve(0, 1);
  }
}

function cellIndex(
  cx: number,
  cy: number,
  cz: number,
  shift: number
): number {
  const size = 1 << shift;
  if (cy < size) {
    return cx | (cy << shift) | (cz << (shift * 2));
  }

  return (size * size * size) + cx + (cz << shift);
}

class SourceRegion {
  readonly chunks: (MeshableChunk | undefined)[] = [];

  #size: number;
  #shift: number;
  #mask: number;
  #min: [number, number, number];
  #base: [number, number, number];
  #span: [number, number, number];

  constructor(
    options: CoarseVoxelChunkOptions
  ) {
    const { source, chunkSize, level, cx, cy, cz } = options;
    const scale = 2 ** level;
    const extent = chunkSize * scale;
    const shift = Math.log2(chunkSize);
    const { position } = source;

    this.#size = chunkSize;
    this.#shift = shift;
    this.#mask = chunkSize - 1;
    this.#min = [
      (cx * extent) - position.x,
      (cy * extent) - position.y,
      (cz * extent) - position.z
    ];
    const low = [this.#min[0], this.#min[1] - 1, this.#min[2]];
    const high = [
      this.#min[0] + extent - 1,
      this.#min[1] + extent + scale - 1,
      this.#min[2] + extent - 1
    ];
    this.#base = [low[0] >> shift, low[1] >> shift, low[2] >> shift];
    this.#span = [
      (high[0] >> shift) - this.#base[0] + 1,
      (high[1] >> shift) - this.#base[1] + 1,
      (high[2] >> shift) - this.#base[2] + 1
    ];

    const [spanX, spanY, spanZ] = this.#span;
    const [baseX, baseY, baseZ] = this.#base;
    for (let dz = 0; dz < spanZ; dz++) {
      for (let dy = 0; dy < spanY; dy++) {
        for (let dx = 0; dx < spanX; dx++) {
          this.chunks.push(source.chunkAt(baseX + dx, baseY + dy, baseZ + dz));
        }
      }
    }
  }

  chunkOffset(
    index: number
  ): [number, number, number] {
    const [spanX, spanY] = this.#span;
    const size = this.#size;
    const dx = index % spanX;
    const dy = Math.floor(index / spanX) % spanY;
    const dz = Math.floor(index / (spanX * spanY));

    return [
      ((this.#base[0] + dx) * size) - this.#min[0],
      ((this.#base[1] + dy) * size) - this.#min[1],
      ((this.#base[2] + dz) * size) - this.#min[2]
    ];
  }

  packedAt(
    x: number,
    y: number,
    z: number
  ): PackedVoxel {
    const shift = this.#shift;
    const mask = this.#mask;
    const sx = this.#min[0] + x;
    const sy = this.#min[1] + y;
    const sz = this.#min[2] + z;
    const [spanX, spanY] = this.#span;
    const ix = (sx >> shift) - this.#base[0];
    const iy = (sy >> shift) - this.#base[1];
    const iz = (sz >> shift) - this.#base[2];
    const chunk = this.chunks[ix + (spanX * (iy + (spanY * iz)))];

    return chunk === undefined ?
      VOXEL_ABSENT :
      chunk.storedAt(sx & mask, sy & mask, sz & mask);
  }
}
