// Import Internal Dependencies
import {
  ChunkGrid,
  TILE_SAMPLES,
  type ChunkTier
} from "../grid/ChunkGrid.ts";

// CONSTANTS
export const HOLE_BYTES = ChunkGrid.at(1).holeBytes;
export const HOLE_TILE_QUADS = TILE_SAMPLES;
export const HOLE_TILE_BYTES = HOLE_TILE_QUADS * HOLE_TILE_QUADS / 8;
const kTileRowBytes = HOLE_TILE_QUADS / 8;

export class HoleMask {
  readonly tier: ChunkTier;
  readonly quads: number;

  #bits: Uint8Array;

  static empty(
    tier: ChunkTier
  ): HoleMask {
    return new HoleMask(new Uint8Array(ChunkGrid.at(tier).holeBytes));
  }

  constructor(
    bits: Uint8Array = new Uint8Array(HOLE_BYTES)
  ) {
    const grid = ChunkGrid.fromHoleBytes(bits.length);
    if (grid === null) {
      throw new RangeError(
        `A hole mask needs ${ChunkGrid.all().map(({ holeBytes }) => holeBytes).join(", ")} bytes, ` +
        `got ${bits.length}.`
      );
    }

    this.tier = grid.tier;
    this.quads = grid.resolution;
    this.#bits = bits.slice();
  }

  get empty(): boolean {
    return this.#bits.every((byte) => byte === 0);
  }

  isHole(
    quadX: number,
    quadZ: number
  ): boolean {
    const index = quadZ * this.quads + quadX;

    return (this.#bits[index >> 3] & (1 << (index & 7))) !== 0;
  }

  anyHole(
    quadX: number,
    quadZ: number,
    span: number
  ): boolean {
    for (let dz = 0; dz < span; dz++) {
      for (let dx = 0; dx < span; dx++) {
        if (this.isHole(quadX + dx, quadZ + dz)) {
          return true;
        }
      }
    }

    return false;
  }

  resample(
    tier: ChunkTier
  ): HoleMask {
    const resampled = HoleMask.empty(tier);
    const ratio = this.tier / tier;
    const span = Math.max(ratio, 1);
    for (let quadZ = 0; quadZ < resampled.quads; quadZ++) {
      for (let quadX = 0; quadX < resampled.quads; quadX++) {
        if (this.anyHole(Math.floor(quadX * ratio), Math.floor(quadZ * ratio), span)) {
          resampled.#punch(quadX, quadZ);
        }
      }
    }

    return resampled;
  }

  load(
    bits: Uint8Array
  ): void {
    if (bits.length !== this.#bits.length) {
      throw new RangeError(
        `A hole mask at x${this.tier} needs ${this.#bits.length} bytes, got ${bits.length}.`
      );
    }

    this.#bits.set(bits);
  }

  copy(): Uint8Array {
    return this.#bits.slice();
  }

  tile(
    tileX: number,
    tileZ: number
  ): Uint8Array {
    const bits = new Uint8Array(HOLE_TILE_BYTES);
    for (let row = 0; row < HOLE_TILE_QUADS; row++) {
      const start = this.#tileRowStart(tileX, tileZ, row);
      bits.set(this.#bits.subarray(start, start + kTileRowBytes), row * kTileRowBytes);
    }

    return bits;
  }

  writeTile(
    tileX: number,
    tileZ: number,
    bits: Uint8Array
  ): void {
    if (bits.length !== HOLE_TILE_BYTES) {
      throw new RangeError(
        `Hole tile ${tileX},${tileZ} needs ${HOLE_TILE_BYTES} bytes, got ${bits.length}.`
      );
    }

    for (let row = 0; row < HOLE_TILE_QUADS; row++) {
      this.#bits.set(
        bits.subarray(row * kTileRowBytes, (row + 1) * kTileRowBytes),
        this.#tileRowStart(tileX, tileZ, row)
      );
    }
  }

  #punch(
    quadX: number,
    quadZ: number
  ): void {
    const index = quadZ * this.quads + quadX;
    this.#bits[index >> 3] |= 1 << (index & 7);
  }

  #tileRowStart(
    tileX: number,
    tileZ: number,
    row: number
  ): number {
    return (tileZ * HOLE_TILE_QUADS + row) * (this.quads / 8) + tileX * kTileRowBytes;
  }
}
