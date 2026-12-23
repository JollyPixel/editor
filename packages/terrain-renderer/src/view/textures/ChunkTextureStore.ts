// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  ChunkCoord,
  type ChunkKey
} from "../../terrain/grid/ChunkCoord.ts";
import type { ChunkTier } from "../../terrain/grid/ChunkGrid.ts";
import {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING
} from "../../terrain/grid/overviewGrid.ts";
import {
  SPLAT_TEXEL_COUNT,
  SPLAT_TEXELS
} from "../../terrain/chunk/SplatMap.ts";
import { SPLAT_CHANNELS } from "../../terrain/chunk/SplatTexels.ts";
import {
  CHUNK_COORDINATE_RANGE,
  MAX_LOADED_CHUNKS
} from "../../terrain/ChunkPlacement.ts";
import type { OverviewReader } from "../../terrain/OverviewMap.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";
import type { TileCoord } from "../../terrain/grid/TileCoord.ts";
import {
  affectedAprons,
  apronSize,
  CHUNK_RECT,
  mergeAprons,
  writeApron,
  writeFineApron,
  type ApronRegion
} from "./heightApron.ts";
import {
  holePyramidSize,
  writeHolePyramid
} from "./holePyramid.ts";
import { RefinedPool } from "./RefinedPool.ts";
import {
  configureNearest,
  createTierArrays,
  type RefinedTier,
  type TierArrays
} from "./TierArrays.ts";

// CONSTANTS
export const LOOKUP_SIZE = CHUNK_COORDINATE_RANGE.max - CHUNK_COORDINATE_RANGE.min + 1;
export const OVERVIEW_TEXTURE_SIZE = LOOKUP_SIZE * OVERVIEW_SAMPLES;
export const TIER_LAYER_STRIDE = 2048;
export const HIGHLIGHT_FLAG = 8;
export const SPLAT_WEIGHT_ROW = SPLAT_TEXELS;
const kSplatMapBytes = SPLAT_TEXEL_COUNT * SPLAT_CHANNELS;
const kSplatLayerBytes = kSplatMapBytes * 2;
const kOverviewComponents = 4;
const kLookupComponents = 4;
const kKnownComponent = 3;

export interface ChunkTextureStoreOptions {
  replaced?: (tier: RefinedTier, arrays: TierArrays) => void;
  /**
   * Most chunks the store holds loaded at once, one texture layer each.
   * @default MAX_LOADED_CHUNKS
   */
  capacity?: number;
}

interface ChunkLayer {
  readonly layer: number;
  readonly tier: ChunkTier;
  readonly tierLayer: number;
}

export function lookupSlot(
  coord: ChunkCoord
): number {
  const x = ((coord.x % LOOKUP_SIZE) + LOOKUP_SIZE) % LOOKUP_SIZE;
  const z = ((coord.z % LOOKUP_SIZE) + LOOKUP_SIZE) % LOOKUP_SIZE;

  return z * LOOKUP_SIZE + x;
}

export class ChunkTextureStore {
  readonly heights: THREE.DataArrayTexture;
  readonly splat: THREE.DataArrayTexture;
  readonly holes: THREE.DataArrayTexture;
  readonly lookup: THREE.DataTexture;
  readonly overview: THREE.DataArrayTexture;
  readonly fades: THREE.DataTexture;

  #terrain: TerrainReader;
  #capacity: number;
  #replaced: NonNullable<ChunkTextureStoreOptions["replaced"]>;
  #base: TierArrays;
  #lookupData = new Float32Array(LOOKUP_SIZE * LOOKUP_SIZE * kLookupComponents);
  #overviewData = new Float32Array(OVERVIEW_TEXTURE_SIZE * OVERVIEW_TEXTURE_SIZE * kOverviewComponents);
  #fadeData = new Float32Array(LOOKUP_SIZE * LOOKUP_SIZE).fill(1);
  #overviewWhole = true;
  #splatData: Uint8Array<ArrayBuffer>;
  #layers = new Map<ChunkKey, ChunkLayer>();
  #highlighted = new Map<ChunkKey, ChunkCoord>();
  #freeLayers: number[] = [];
  #refined: Record<RefinedTier, RefinedPool>;

  constructor(
    terrain: TerrainReader,
    options: ChunkTextureStoreOptions = {}
  ) {
    this.#terrain = terrain;
    this.#capacity = options.capacity ?? MAX_LOADED_CHUNKS;
    this.#splatData = new Uint8Array(kSplatLayerBytes * this.#capacity);
    this.#replaced = options.replaced ?? (() => undefined);
    this.#base = createTierArrays(1, this.#capacity);
    this.heights = this.#base.heights;
    this.holes = this.#base.holes;
    this.splat = new THREE.DataArrayTexture(
      this.#splatData,
      SPLAT_TEXELS,
      SPLAT_TEXELS * 2,
      this.#capacity
    );
    this.splat.format = THREE.RGBAFormat;
    this.splat.type = THREE.UnsignedByteType;
    configureNearest(this.splat);
    this.#refined = {
      2: new RefinedPool(2, this.#capacity),
      4: new RefinedPool(4, this.#capacity)
    };

    this.lookup = new THREE.DataTexture(
      this.#lookupData,
      LOOKUP_SIZE,
      LOOKUP_SIZE,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    configureNearest(this.lookup);

    this.overview = new THREE.DataArrayTexture(
      this.#overviewData,
      OVERVIEW_TEXTURE_SIZE,
      OVERVIEW_SAMPLES,
      LOOKUP_SIZE
    );
    this.overview.format = THREE.RGBAFormat;
    this.overview.type = THREE.FloatType;
    configureNearest(this.overview);
    this.overview.onUpdate = () => {
      this.#overviewWhole = false;
    };
    this.fades = new THREE.DataTexture(
      this.#fadeData,
      LOOKUP_SIZE,
      LOOKUP_SIZE,
      THREE.RedFormat,
      THREE.FloatType
    );
    configureNearest(this.fades);
    for (let layer = this.#capacity - 1; layer >= 0; layer--) {
      this.#freeLayers.push(layer);
    }
  }

  get size(): number {
    return this.#layers.size;
  }

  chunkFade(
    coord: ChunkCoord
  ): number {
    return this.#fadeData[lookupSlot(coord)];
  }

  fade(
    coord: ChunkCoord,
    amount: number
  ): void {
    this.#fadeData[lookupSlot(coord)] = Math.min(Math.max(amount, 0), 1);
    this.fades.needsUpdate = true;
  }

  layer(
    coord: ChunkCoord
  ): number | undefined {
    return this.#layers.get(coord.key)?.layer;
  }

  tierLayer(
    coord: ChunkCoord
  ): { tier: ChunkTier; layer: number; } | undefined {
    const entry = this.#layers.get(coord.key);

    return entry === undefined ? undefined : { tier: entry.tier, layer: entry.tierLayer };
  }

  refinedArrays(
    tier: RefinedTier
  ): TierArrays {
    return this.#refined[tier].arrays;
  }

  clear(): void {
    for (const key of [...this.#layers.keys()]) {
      this.#release(key);
    }
    this.#lookupData.fill(0);
    this.lookup.needsUpdate = true;
    this.#overviewData.fill(0);
    this.#uploadOverview();
  }

  chunkAdded(
    coord: ChunkCoord
  ): void {
    const chunk = this.#terrain.chunk(coord);
    if (chunk === undefined) {
      throw new Error(`Chunk ${coord.key} does not exist.`);
    }

    if (this.#layers.has(coord.key)) {
      throw new Error(`Chunk ${coord.key} is already in the view.`);
    }

    this.#claimSlot(coord);
    const layer = this.#freeLayers.pop();
    if (layer === undefined) {
      throw new RangeError(`A terrain view holds at most ${this.#capacity} chunks.`);
    }

    this.#place(coord, layer, chunk.tier);
    this.#writeOverview(coord);
    this.#writeSplat(coord);
    this.#writeAprons(affectedAprons(coord, CHUNK_RECT));
  }

  chunkRemoved(
    coord: ChunkCoord
  ): void {
    if (this.#terrain.has(coord)) {
      throw new Error(`Chunk ${coord.key} must leave the terrain before the view.`);
    }

    this.#release(coord.key);
    this.#forgetOrKeep(coord);
    this.#writeAprons(affectedAprons(coord, CHUNK_RECT));
  }

  overviewChanged(
    coords: Iterable<ChunkCoord>
  ): void {
    const regions: ApronRegion[] = [];
    for (const coord of coords) {
      if (this.#layers.has(coord.key)) {
        this.#writeOverview(coord);
      }
      else if (this.#terrain.knows(coord)) {
        this.#claimSlot(coord);
        this.#writeLookup(coord, 0, 1);
        this.#writeOverview(coord);
      }
      else {
        this.#forgetOrKeep(coord);
      }
      regions.push(...affectedAprons(coord, CHUNK_RECT));
    }
    this.#writeAprons(mergeAprons(regions));
  }

  tilesChanged(
    tiles: Iterable<TileCoord>
  ): void {
    const regions: ApronRegion[] = [];
    const changed = new Map<ChunkKey, ChunkCoord>();
    for (const tile of tiles) {
      if (!this.#layers.has(tile.chunk.key)) {
        continue;
      }
      changed.set(tile.chunk.key, tile.chunk);
      if (this.#retier(tile.chunk)) {
        regions.push(...affectedAprons(tile.chunk, CHUNK_RECT));
        continue;
      }

      const { x, z, size } = tile.area;
      regions.push(...affectedAprons(tile.chunk, { x, z, width: size, depth: size }));
    }
    for (const coord of changed.values()) {
      this.#writeOverview(coord);
    }
    this.#writeAprons(mergeAprons(regions));
  }

  highlight(
    coords: Iterable<ChunkCoord>
  ): void {
    const previous = this.#highlighted;
    this.#highlighted = new Map([...coords].map((coord) => [coord.key, coord]));
    const lookup = this.#lookupData;
    for (const coord of new Map([...previous, ...this.#highlighted]).values()) {
      const slot = lookupSlot(coord) * kLookupComponents;
      const known = lookup[slot + kKnownComponent] % HIGHLIGHT_FLAG;
      if (known !== 0 && lookup[slot + 1] === coord.x && lookup[slot + 2] === coord.z) {
        lookup[slot + kKnownComponent] = known + (this.#highlighted.has(coord.key) ? HIGHLIGHT_FLAG : 0);
        this.lookup.needsUpdate = true;
      }
    }
  }

  splatChanged(
    tiles: Iterable<TileCoord>
  ): void {
    for (const coord of uniqueChunks(tiles)) {
      this.#writeSplat(coord);
      this.#writeOverview(coord);
    }
  }

  holesChanged(
    tiles: Iterable<TileCoord>
  ): void {
    for (const coord of uniqueChunks(tiles)) {
      if (this.#retier(coord)) {
        this.#writeAprons(affectedAprons(coord, CHUNK_RECT));
      }
      else {
        this.#writeHoles(coord);
      }
    }
  }

  dispose(): void {
    this.heights.dispose();
    this.splat.dispose();
    this.holes.dispose();
    this.#refined[2].dispose();
    this.#refined[4].dispose();
    this.lookup.dispose();
    this.overview.dispose();
    this.fades.dispose();
  }

  #place(
    coord: ChunkCoord,
    layer: number,
    tier: ChunkTier
  ): void {
    let tierLayer = layer;
    if (tier !== 1) {
      const pool = this.#refined[tier];
      const claimed = pool.claim();
      tierLayer = claimed.layer;
      if (claimed.grown) {
        this.#replaced(tier, pool.arrays);
      }
    }
    this.#layers.set(coord.key, { layer, tier, tierLayer });
    this.#writeLookup(coord, layer + 1 + (tier === 1 ? 0 : tierLayer * TIER_LAYER_STRIDE), tier);
    this.#writeHoles(coord);
  }

  #retier(
    coord: ChunkCoord
  ): boolean {
    const entry = this.#layers.get(coord.key);
    const chunk = this.#terrain.chunk(coord);
    if (entry === undefined || chunk === undefined || chunk.tier === entry.tier) {
      return false;
    }

    if (entry.tier !== 1) {
      this.#refined[entry.tier].release(entry.tierLayer);
    }
    this.#place(coord, entry.layer, chunk.tier);
    this.#writeOverview(coord);

    return true;
  }

  #release(
    key: ChunkKey
  ): void {
    const entry = this.#layers.get(key);
    if (entry === undefined) {
      return;
    }

    this.#layers.delete(key);
    this.#freeLayers.push(entry.layer);
    if (entry.tier !== 1) {
      this.#refined[entry.tier].release(entry.tierLayer);
    }
  }

  #claimSlot(
    coord: ChunkCoord
  ): void {
    const slot = lookupSlot(coord) * kLookupComponents;
    const lookup = this.#lookupData;
    const taken = lookup[slot + kKnownComponent] !== 0 &&
      (lookup[slot + 1] !== coord.x || lookup[slot + 2] !== coord.z);
    if (taken) {
      throw new RangeError(
        `Chunk ${coord.key} shares its lookup slot with chunk ` +
        `${lookup[slot + 1]},${lookup[slot + 2]}; a terrain spans at most ${LOOKUP_SIZE} chunks per axis.`
      );
    }
  }

  #writeLookup(
    coord: ChunkCoord,
    layer: number,
    known: number
  ): void {
    const lookup = this.#lookupData;
    const flag = this.#highlighted.has(coord.key) ? HIGHLIGHT_FLAG : 0;
    lookup.set([layer, coord.x, coord.z, known + flag], lookupSlot(coord) * kLookupComponents);
    this.lookup.needsUpdate = true;
  }

  #forgetOrKeep(
    coord: ChunkCoord
  ): void {
    const slot = lookupSlot(coord) * kLookupComponents;
    const lookup = this.#lookupData;
    if (lookup[slot + 1] !== coord.x || lookup[slot + 2] !== coord.z) {
      return;
    }

    if (this.#terrain.knows(coord)) {
      this.#writeLookup(coord, 0, 1);
      this.#writeOverview(coord);
    }
    else {
      lookup.fill(0, slot, slot + kLookupComponents);
      this.lookup.needsUpdate = true;
      this.#writeOverview(
        coord,
        new Float32Array(OVERVIEW_SAMPLE_COUNT),
        new Uint8Array(OVERVIEW_SAMPLE_COUNT)
      );
    }
  }

  #writeOverview(
    coord: ChunkCoord,
    samples = this.#terrain.overview.samples(coord),
    materials = this.#terrain.overview.materials(coord)
  ): void {
    if (samples === undefined) {
      return;
    }

    const data = this.#overviewData;
    const originX = overviewTexel(coord.x);
    const originZ = overviewTexel(coord.z);
    for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
      for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
        const sample = row * OVERVIEW_SAMPLES + column;
        const texel = ((originZ + row) * OVERVIEW_TEXTURE_SIZE + originX + column) * kOverviewComponents;
        data[texel] = samples[sample];
        if (materials !== undefined) {
          data[texel + 1] = materials[sample];
        }
        data[texel + 2] = 0;
        data[texel + 3] = 0;
      }
    }
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.#writeOverviewSlopes(new ChunkCoord(coord.x + dx, coord.z + dz));
      }
    }
    this.#uploadOverview([coord.z - 1, coord.z, coord.z + 1]);
  }

  #uploadOverview(
    chunkRows?: Iterable<number>
  ): void {
    if (chunkRows === undefined) {
      this.#overviewWhole = true;
      this.overview.clearLayerUpdates();
    }
    else if (!this.#overviewWhole) {
      for (const row of chunkRows) {
        this.overview.addLayerUpdate(lookupRow(row));
      }
    }
    this.overview.needsUpdate = true;
  }

  #writeOverviewSlopes(
    coord: ChunkCoord
  ): void {
    const slot = lookupSlot(coord) * kLookupComponents;
    const owned = this.#lookupData[slot + 1] === coord.x && this.#lookupData[slot + 2] === coord.z;
    if (!owned || !this.#terrain.overview.has(coord)) {
      return;
    }

    const { overview } = this.#terrain;
    const data = this.#overviewData;
    const originX = overviewTexel(coord.x);
    const originZ = overviewTexel(coord.z);
    const firstX = coord.x * OVERVIEW_SAMPLES;
    const firstZ = coord.z * OVERVIEW_SAMPLES;
    for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
      for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
        const gridX = firstX + column;
        const gridZ = firstZ + row;
        const height = gridHeight(overview, gridX, gridZ, 0);
        const east = gridHeight(overview, gridX + 1, gridZ, height);
        const west = gridHeight(overview, gridX - 1, gridZ, height);
        const north = gridHeight(overview, gridX, gridZ + 1, height);
        const south = gridHeight(overview, gridX, gridZ - 1, height);
        const texel = ((originZ + row) * OVERVIEW_TEXTURE_SIZE + originX + column) * kOverviewComponents;
        data[texel + 2] = (east - west) / (OVERVIEW_SPACING * 2);
        data[texel + 3] = (north - south) / (OVERVIEW_SPACING * 2);
      }
    }
  }

  #writeSplat(
    coord: ChunkCoord
  ): void {
    const entry = this.#layers.get(coord.key);
    const chunk = this.#terrain.chunk(coord);
    if (entry === undefined || chunk === undefined) {
      return;
    }

    const { indices, weights } = chunk.splat.copy();
    const offset = entry.layer * kSplatLayerBytes;
    this.#splatData.set(indices, offset);
    this.#splatData.set(weights, offset + kSplatMapBytes);
    this.splat.addLayerUpdate(entry.layer);
    this.splat.needsUpdate = true;
  }

  #writeHoles(
    coord: ChunkCoord
  ): void {
    const entry = this.#layers.get(coord.key);
    const chunk = this.#terrain.chunk(coord);
    if (entry === undefined || chunk === undefined || chunk.tier !== entry.tier) {
      return;
    }

    const { holes, holeData: data } = this.#tierArrays(entry.tier);
    const { texels } = holePyramidSize(entry.tier);
    writeHolePyramid(
      chunk.holes,
      data.subarray(entry.tierLayer * texels, (entry.tierLayer + 1) * texels),
      entry.tier
    );
    holes.addLayerUpdate(entry.tierLayer);
    holes.needsUpdate = true;
  }

  #writeAprons(
    regions: Iterable<ApronRegion>
  ): void {
    for (const { coord, samples } of regions) {
      const entry = this.#layers.get(coord.key);
      const chunk = this.#terrain.chunk(coord);
      if (entry === undefined || chunk === undefined || chunk.tier !== entry.tier) {
        continue;
      }

      const { heights, heightData } = this.#tierArrays(entry.tier);
      const size = apronSize(entry.tier) ** 2;
      const apron = heightData.subarray(entry.tierLayer * size, (entry.tierLayer + 1) * size);
      if (entry.tier === 1) {
        writeApron(this.#terrain, coord, apron, samples);
      }
      else {
        writeFineApron(this.#terrain, coord, apron);
      }
      heights.addLayerUpdate(entry.tierLayer);
      heights.needsUpdate = true;
    }
  }

  #tierArrays(
    tier: ChunkTier
  ): TierArrays {
    return tier === 1 ? this.#base : this.#refined[tier].arrays;
  }
}
function uniqueChunks(
  tiles: Iterable<TileCoord>
): IterableIterator<ChunkCoord> {
  const chunks = new Map<ChunkKey, ChunkCoord>();
  for (const { chunk } of tiles) {
    chunks.set(chunk.key, chunk);
  }

  return chunks.values();
}

function overviewTexel(
  chunk: number
): number {
  return lookupRow(chunk) * OVERVIEW_SAMPLES;
}

function lookupRow(
  chunk: number
): number {
  return ((chunk % LOOKUP_SIZE) + LOOKUP_SIZE) % LOOKUP_SIZE;
}

function gridHeight(
  overview: OverviewReader,
  gridX: number,
  gridZ: number,
  fallback: number
): number {
  return overview.heightAt(gridX * OVERVIEW_SPACING, gridZ * OVERVIEW_SPACING) ?? fallback;
}
