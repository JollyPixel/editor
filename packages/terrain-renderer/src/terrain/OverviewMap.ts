// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  type ChunkKey
} from "./grid/ChunkCoord.ts";
import { HeightRange } from "./chunk/HeightRange.ts";
import type { TerrainChunk } from "./chunk/TerrainChunk.ts";
import {
  isOverviewTile,
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING
} from "./grid/overviewGrid.ts";
import type { TileCoord } from "./grid/TileCoord.ts";

// CONSTANTS
const kLatticeSide = OVERVIEW_SAMPLES + 1;

export interface OverviewDetail {
  readonly height: number;
  readonly angle: number;
}

export interface OverviewReader {
  readonly size: number;

  has(coord: ChunkCoord): boolean;
  coords(): IterableIterator<ChunkCoord>;
  entries(): IterableIterator<OverviewChunk>;
  samples(coord: ChunkCoord): Float32Array | undefined;
  detail(coord: ChunkCoord): OverviewDetail | undefined;
  materials(coord: ChunkCoord): Uint8Array | undefined;
  heightRange(coord: ChunkCoord): HeightRange | undefined;
  heightAt(sampleX: number, sampleZ: number): number | undefined;
  interpolate(sampleX: number, sampleZ: number): number | undefined;
}

export interface OverviewChunk {
  readonly coord: ChunkCoord;
  readonly samples: Float32Array;
  readonly materials: Uint8Array;
  readonly detail: OverviewDetail | undefined;
}

interface OverviewEntry {
  readonly coord: ChunkCoord;
  readonly samples: Float32Array;
  readonly materials: Uint8Array;
  range: HeightRange;
  detail: OverviewDetail | undefined;
  source: OverviewSource | null;
}

export type OverviewSource = Pick<TerrainChunk, "coord" | "height">;

export class OverviewMap implements OverviewReader {
  #entries = new Map<ChunkKey, OverviewEntry>();

  get size(): number {
    return this.#entries.size;
  }

  has(
    coord: ChunkCoord
  ): boolean {
    return this.#entries.has(coord.key);
  }

  * coords(): IterableIterator<ChunkCoord> {
    for (const { coord } of this.#entries.values()) {
      yield coord;
    }
  }

  * entries(): IterableIterator<OverviewChunk> {
    for (const entry of this.#entries.values()) {
      yield {
        coord: entry.coord,
        samples: entry.samples.slice(),
        materials: entry.materials.slice(),
        detail: measured(entry)
      };
    }
  }

  samples(
    coord: ChunkCoord
  ): Float32Array | undefined {
    return this.#entries.get(coord.key)?.samples.slice();
  }

  detail(
    coord: ChunkCoord
  ): OverviewDetail | undefined {
    const entry = this.#entries.get(coord.key);

    return entry === undefined ? undefined : measured(entry);
  }

  materials(
    coord: ChunkCoord
  ): Uint8Array | undefined {
    return this.#entries.get(coord.key)?.materials.slice();
  }

  heightRange(
    coord: ChunkCoord
  ): HeightRange | undefined {
    return this.#entries.get(coord.key)?.range;
  }

  heightAt(
    sampleX: number,
    sampleZ: number
  ): number | undefined {
    if (sampleX % OVERVIEW_SPACING !== 0 || sampleZ % OVERVIEW_SPACING !== 0) {
      return undefined;
    }

    return this.#gridHeight(sampleX / OVERVIEW_SPACING, sampleZ / OVERVIEW_SPACING);
  }

  interpolate(
    sampleX: number,
    sampleZ: number
  ): number | undefined {
    const gridX = Math.floor(sampleX / OVERVIEW_SPACING);
    const gridZ = Math.floor(sampleZ / OVERVIEW_SPACING);
    const base = this.#gridHeight(gridX, gridZ);
    if (base === undefined) {
      return undefined;
    }

    const east = this.#gridHeight(gridX + 1, gridZ) ?? base;
    const north = this.#gridHeight(gridX, gridZ + 1) ?? base;
    const corner = this.#gridHeight(gridX + 1, gridZ + 1) ?? base;
    const blendX = sampleX / OVERVIEW_SPACING - gridX;
    const blendZ = sampleZ / OVERVIEW_SPACING - gridZ;
    const near = base + (east - base) * blendX;
    const far = north + (corner - north) * blendX;

    return near + (far - near) * blendZ;
  }

  set(
    coord: ChunkCoord,
    samples: Float32Array,
    materials: Uint8Array = new Uint8Array(OVERVIEW_SAMPLE_COUNT),
    detail?: OverviewDetail
  ): void {
    this.#store(coord, samples, materials, detail, null);
  }

  followChunk(
    chunk: OverviewSource,
    materials: Uint8Array = new Uint8Array(OVERVIEW_SAMPLE_COUNT)
  ): void {
    this.#store(chunk.coord, overviewSamples(chunk), materials, undefined, chunk);
  }

  refreshChunk(
    chunk: OverviewSource
  ): boolean {
    const entry = this.#entries.get(chunk.coord.key);
    if (entry === undefined) {
      return false;
    }

    entry.samples.set(overviewSamples(chunk));
    entry.range = HeightRange.measure(entry.samples);
    entry.detail = undefined;
    entry.source = chunk;

    return true;
  }

  detachChunk(
    coord: ChunkCoord
  ): void {
    const entry = this.#entries.get(coord.key);
    if (entry !== undefined) {
      entry.detail = measured(entry);
      entry.source = null;
    }
  }

  writeMaterials(
    coord: ChunkCoord,
    materials: Uint8Array
  ): boolean {
    const entry = this.#entries.get(coord.key);
    if (entry === undefined || materials.length !== OVERVIEW_SAMPLE_COUNT) {
      return false;
    }

    entry.materials.set(materials);

    return true;
  }

  writeTileMaterial(
    tile: TileCoord,
    slot: number
  ): boolean {
    const entry = this.#entries.get(tile.chunk.key);
    if (entry === undefined || !isOverviewTile(tile)) {
      return false;
    }

    const { x, z } = tile.localGrid;
    entry.materials[(z / OVERVIEW_SPACING) * OVERVIEW_SAMPLES + x / OVERVIEW_SPACING] = slot;

    return true;
  }

  writeSamples(
    coord: ChunkCoord,
    samples: Float32Array,
    detail?: OverviewDetail
  ): boolean {
    const entry = this.#entries.get(coord.key);
    if (entry === undefined || samples.length !== OVERVIEW_SAMPLE_COUNT) {
      return false;
    }

    entry.samples.set(samples);
    entry.range = HeightRange.measure(entry.samples);
    entry.detail = detail;
    entry.source = null;

    return true;
  }

  delete(
    coord: ChunkCoord
  ): void {
    this.#entries.delete(coord.key);
  }

  clear(): void {
    this.#entries.clear();
  }

  #store(
    coord: ChunkCoord,
    samples: Float32Array,
    materials: Uint8Array,
    detail: OverviewDetail | undefined,
    source: OverviewSource | null
  ): void {
    if (samples.length !== OVERVIEW_SAMPLE_COUNT || materials.length !== OVERVIEW_SAMPLE_COUNT) {
      throw new RangeError(
        `Chunk ${coord.key} needs ${OVERVIEW_SAMPLE_COUNT} overview samples and materials, ` +
        `got ${samples.length} and ${materials.length}.`
      );
    }

    const copy = samples.slice();
    this.#entries.set(coord.key, {
      coord,
      samples: copy,
      materials: materials.slice(),
      range: HeightRange.measure(copy),
      detail,
      source
    });
  }

  #gridHeight(
    gridX: number,
    gridZ: number
  ): number | undefined {
    const coord = new ChunkCoord(
      Math.floor(gridX / OVERVIEW_SAMPLES),
      Math.floor(gridZ / OVERVIEW_SAMPLES)
    );
    const index = (gridZ - coord.z * OVERVIEW_SAMPLES) * OVERVIEW_SAMPLES +
      gridX - coord.x * OVERVIEW_SAMPLES;

    return this.#entries.get(coord.key)?.samples[index];
  }
}

export function chunkOverview(
  chunk: Pick<TerrainChunk, "height">
): { samples: Float32Array; detail: OverviewDetail; } {
  return {
    samples: overviewSamples(chunk),
    detail: measureDetail(chunk, overviewLattice(chunk))
  };
}

function measured(
  entry: OverviewEntry
): OverviewDetail | undefined {
  if (entry.detail === undefined && entry.source !== null) {
    entry.detail = measureDetail(entry.source, overviewLattice(entry.source));
  }

  return entry.detail;
}

function overviewSamples(
  chunk: Pick<TerrainChunk, "height">
): Float32Array {
  const samples = new Float32Array(OVERVIEW_SAMPLE_COUNT);
  for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
    for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
      samples[row * OVERVIEW_SAMPLES + column] = chunk.height(
        column * OVERVIEW_SPACING,
        row * OVERVIEW_SPACING
      );
    }
  }

  return samples;
}

function extendedHeight(
  chunk: Pick<TerrainChunk, "height">,
  x: number,
  z: number
): number {
  const last = CHUNK_SAMPLES - 1;
  const clampedX = Math.min(x, last);
  const clampedZ = Math.min(z, last);
  const stepX = x > last ? chunk.height(last, clampedZ) - chunk.height(last - 1, clampedZ) : 0;
  const stepZ = z > last ? chunk.height(clampedX, last) - chunk.height(clampedX, last - 1) : 0;

  return chunk.height(clampedX, clampedZ) + stepX + stepZ;
}

function measureDetail(
  chunk: Pick<TerrainChunk, "height">,
  lattice: Float64Array
): OverviewDetail {
  let height = 0;
  let angle = 0;
  for (let z = 0; z < CHUNK_SAMPLES; z++) {
    for (let x = 0; x < CHUNK_SAMPLES; x++) {
      const h00 = chunk.height(x, z);
      const h10 = extendedHeight(chunk, x + 1, z);
      const h01 = extendedHeight(chunk, x, z + 1);
      const h11 = extendedHeight(chunk, x + 1, z + 1);
      const coarse = latticeSurface(lattice, x + 0.5, z + 0.5);
      height = Math.max(height, Math.abs(h00 - latticeSurface(lattice, x, z).height));
      angle = Math.max(angle, normalAngle(
        (h10 - h00 + h11 - h01) / 2,
        (h01 - h00 + h11 - h10) / 2,
        coarse.slopeX,
        coarse.slopeZ
      ));
    }
  }

  return {
    height,
    angle
  };
}

function latticeSurface(
  lattice: Float64Array,
  x: number,
  z: number
): { height: number; slopeX: number; slopeZ: number; } {
  const column = Math.min(Math.floor(x / OVERVIEW_SPACING), OVERVIEW_SAMPLES - 1);
  const row = Math.min(Math.floor(z / OVERVIEW_SPACING), OVERVIEW_SAMPLES - 1);
  const blendX = x / OVERVIEW_SPACING - column;
  const blendZ = z / OVERVIEW_SPACING - row;
  const h00 = lattice[row * kLatticeSide + column];
  const h10 = lattice[row * kLatticeSide + column + 1];
  const h01 = lattice[(row + 1) * kLatticeSide + column];
  const h11 = lattice[(row + 1) * kLatticeSide + column + 1];
  const near = h00 + (h10 - h00) * blendX;
  const far = h01 + (h11 - h01) * blendX;

  return {
    height: near + (far - near) * blendZ,
    slopeX: ((h10 - h00) * (1 - blendZ) + (h11 - h01) * blendZ) / OVERVIEW_SPACING,
    slopeZ: (far - near) / OVERVIEW_SPACING
  };
}

function normalAngle(
  slopeX: number,
  slopeZ: number,
  otherSlopeX: number,
  otherSlopeZ: number
): number {
  const dot = slopeX * otherSlopeX + slopeZ * otherSlopeZ + 1;
  const length = Math.hypot(slopeX, slopeZ, 1) * Math.hypot(otherSlopeX, otherSlopeZ, 1);

  return Math.acos(Math.min(1, Math.max(-1, dot / length))) * 180 / Math.PI;
}

function overviewLattice(
  chunk: Pick<TerrainChunk, "height">
): Float64Array {
  const lattice = new Float64Array(kLatticeSide * kLatticeSide);
  for (let row = 0; row < kLatticeSide; row++) {
    for (let column = 0; column < kLatticeSide; column++) {
      lattice[row * kLatticeSide + column] = extendedHeight(
        chunk,
        column * OVERVIEW_SPACING,
        row * OVERVIEW_SPACING
      );
    }
  }

  return lattice;
}
