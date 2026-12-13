// Import Third-party Dependencies
import {
  chunkResolution,
  chunkSampleCount,
  ChunkCoord,
  DEFAULT_MATERIAL_TEXTURE_SIZE,
  holeBytes,
  OVERVIEW_SAMPLE_COUNT,
  overviewSamples,
  SplatMap,
  tierOfSampleCount,
  type ChunkTier,
  type OverviewChunk,
  type SplatTexels,
  type TerrainChunk,
  type TerrainReader,
  type TileCoord,
  type TilePatch
} from "@jolly-pixel/terrain.renderer";
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import {
  decodeChunkHeightBytes,
  decodeHeightBytes,
  encodeHeightBytes
} from "../network/heights.ts";
import {
  decodeHoles,
  decodeHoleTilePatch,
  type HoleTilePatch
} from "../network/holes.ts";
import {
  decodeMaterials,
  decodeSplatBytes,
  decodeSplatTilePatch,
  encodeSplatBytes,
  type SplatTilePatch
} from "../network/splat.ts";
import {
  CHUNK_COORDINATE_RANGE,
  MAX_TERRAIN_CHUNKS
} from "../network/TerrainCommand.schema.ts";
import { decodeTilePatch } from "../network/tilePatches.ts";
import {
  acceptsPoiCommand,
  applyPoiCommand,
  isPoiCommand
} from "./poiCommands.ts";
import {
  TerrainPointsOfInterest,
  type TerrainPointsOfInterestReader
} from "./TerrainPointsOfInterest.ts";
import {
  acceptsMaterialCommand,
  applyMaterialCommand,
  isMaterialCommand
} from "./materialCommands.ts";
import {
  GROUND_MATERIAL,
  TerrainMaterials
} from "./TerrainMaterials.ts";
import type {
  TerrainModel,
  TerrainModelReader
} from "./TerrainModel.ts";
import type {
  ChunkEntry,
  TerrainChunkCommand,
  TerrainCommand,
  TerrainManifest,
  TerrainSnapshot
} from "../network/types.ts";

// CONSTANTS
export { MAX_TERRAIN_CHUNKS };

export interface LoadedChunkEntry {
  readonly x: number;
  readonly z: number;
  readonly heights: Uint8Array;
  readonly splat: Uint8Array;
  readonly holes?: Uint8Array;
}

type TerrainEdit =
  | {
    readonly action: "chunk-added";
    readonly coord: ChunkCoord;
    readonly heights: Float32Array;
    readonly splat: SplatTexels | undefined;
    readonly holes: Uint8Array | undefined;
  }
  | {
    readonly action: "chunk-removed";
    readonly coord: ChunkCoord;
  }
  | {
    readonly action: "tier-changed";
    readonly coord: ChunkCoord;
    readonly tier: ChunkTier;
    readonly heights: Float32Array;
    readonly holes: Uint8Array | undefined;
  }
  | {
    readonly action: "heights-patched";
    readonly patches: readonly TilePatch[];
  }
  | {
    readonly action: "splat-patched";
    readonly patches: readonly SplatTilePatch[];
  }
  | {
    readonly action: "holes-patched";
    readonly patches: readonly HoleTilePatch[];
  };

export function acceptsTerrainCommand(
  model: TerrainModelReader,
  command: TerrainCommand
): boolean {
  if (isMaterialCommand(command)) {
    return acceptsMaterialCommand(model.materials, command);
  }
  if (isPoiCommand(command)) {
    return acceptsPoiCommand(model.pointsOfInterest, command);
  }

  const { terrain } = model;
  const edit = terrainEdit(command);
  if (edit === null) {
    return false;
  }

  switch (edit.action) {
    case "chunk-added":
      return acceptsChunkAdd(terrain, edit.coord);
    case "chunk-removed":
      return acceptsChunkRemoval(terrain, edit.coord);
    case "tier-changed":
      return terrain.knows(edit.coord);
    case "heights-patched":
    case "holes-patched":
      return edit.patches.every(({ tile }) => terrain.knows(tile.chunk) &&
        (terrain.chunk(tile.chunk)?.tier ?? tile.tier) === tile.tier);
    case "splat-patched":
      return edit.patches.every(({ tile }) => terrain.knows(tile.chunk));
  }
}

export function acceptsChunkAdd(
  terrain: TerrainReader,
  coord: ChunkCoord
): boolean {
  const { min, max } = CHUNK_COORDINATE_RANGE;

  return [coord.x, coord.z].every((value) => value >= min && value <= max) &&
    !terrain.knows(coord) &&
    terrain.overview.size < MAX_TERRAIN_CHUNKS &&
    (terrain.overview.size === 0 || terrain.touches(coord));
}

export function acceptsChunkRemoval(
  terrain: TerrainReader,
  coord: ChunkCoord
): boolean {
  return terrain.knows(coord) && terrain.overview.size > 1;
}

export function applyTerrainCommand(
  model: TerrainModel,
  command: TerrainCommand,
  loads: (coord: ChunkCoord) => boolean = () => true
): void {
  if (isMaterialCommand(command)) {
    applyMaterialCommand(model.materials, command);

    return;
  }
  if (isPoiCommand(command)) {
    applyPoiCommand(model.pointsOfInterest, command);

    return;
  }

  const { terrain } = model;
  const edit = terrainEdit(command);
  if (edit === null) {
    throw new RangeError(`Terrain command "${command.action}" has invalid data.`);
  }

  switch (edit.action) {
    case "chunk-added":
      if (loads(edit.coord)) {
        terrain.addChunk(edit.coord, edit.heights, edit.splat, edit.holes);
      }
      else {
        const { heights } = edit;
        const tier = tierOfSampleCount(heights.length) ?? 1;
        const resolution = chunkResolution(tier);
        terrain.addUnloadedChunk(
          edit.coord,
          overviewSamples({
            height: (localX, localZ) => heights[localZ * tier * resolution + localX * tier]
          }),
          edit.splat === undefined ? undefined : new SplatMap(edit.splat).overviewMaterials()
        );
      }
      break;
    case "chunk-removed":
      terrain.removeChunk(edit.coord);
      break;
    case "tier-changed":
      if (terrain.has(edit.coord)) {
        terrain.changeTier(edit.coord, edit.heights, edit.holes);
      }
      break;
    case "heights-patched":
      for (const { tile, heights } of edit.patches) {
        if (terrain.has(tile.chunk)) {
          terrain.writeTile(tile, heights);
        }
        else {
          terrain.writeOverviewTile(tile, heights);
        }
      }
      break;
    case "splat-patched":
      for (const { tile, splat } of edit.patches) {
        if (terrain.has(tile.chunk)) {
          terrain.writeSplatTile(tile, splat);
        }
        else {
          terrain.writeOverviewSplatTile(tile, splat);
        }
      }
      break;
    case "holes-patched":
      for (const { tile, holes } of edit.patches) {
        if (terrain.has(tile.chunk)) {
          terrain.writeHoleTile(tile, holes);
        }
      }
      break;
  }
}

function terrainEdit(
  command: TerrainChunkCommand
): TerrainEdit | null {
  if (command.action === "heights-patched") {
    const patches = uniquePatches(command.tiles, decodeTilePatch);

    return patches === null ? null : { action: command.action, patches };
  }
  if (command.action === "splat-patched") {
    const patches = uniquePatches(command.tiles, decodeSplatTilePatch);

    return patches === null ? null : { action: command.action, patches };
  }
  if (command.action === "holes-patched") {
    const patches = uniquePatches(command.tiles, decodeHoleTilePatch);

    return patches === null ? null : { action: command.action, patches };
  }

  const coord = new ChunkCoord(command.x, command.z);
  if (command.action === "chunk-removed") {
    return { action: "chunk-removed", coord };
  }

  const heights = decodeChunkHeightBytes(command.heights);
  const tier = heights === null ? null : tierOfSampleCount(heights.length);
  if (heights === null || tier === null) {
    return null;
  }

  const holes = command.holes === undefined ? undefined : decodeHoles(command.holes, holeBytes(tier));
  if (holes === null) {
    return null;
  }
  if (command.action === "tier-changed") {
    return command.tier === tier ? { action: "tier-changed", coord, tier, heights, holes } : null;
  }

  const splat = command.splat === undefined ? undefined : decodeSplatBytes(command.splat);

  return splat === null ? null : { action: "chunk-added", coord, heights, splat, holes };
}

function uniquePatches<TEncoded, TPatch extends { readonly tile: TileCoord; }>(
  tiles: readonly TEncoded[],
  decode: (encoded: TEncoded) => TPatch | null
): TPatch[] | null {
  const patches: TPatch[] = [];
  const keys = new Set<string>();
  for (const encoded of tiles) {
    const patch = decode(encoded);
    if (patch === null || keys.has(patch.tile.key)) {
      return null;
    }
    keys.add(patch.tile.key);
    patches.push(patch);
  }

  return patches;
}

export function terrainSnapshot(
  { terrain, materials, pointsOfInterest }: TerrainModelReader
): TerrainSnapshot {
  return {
    chunks: Array.from(terrain.overview.entries(), (overview) => {
      const chunk = terrain.chunk(overview.coord);

      return chunk === undefined ? overviewEntry(terrain, overview) : loadedChunkEntry(chunk);
    }),
    materials: materials.materials(),
    textureSize: materials.textureSize,
    ...listedPointsOfInterest(pointsOfInterest)
  };
}

export function terrainManifest(
  { terrain, materials, pointsOfInterest }: TerrainModelReader
): TerrainManifest {
  return {
    chunks: Array.from(terrain.overview.entries(), (overview) => overviewEntry(terrain, overview)),
    materials: materials.materials(),
    textureSize: materials.textureSize,
    ...listedPointsOfInterest(pointsOfInterest)
  };
}

function listedPointsOfInterest(
  points: TerrainPointsOfInterestReader
): Pick<TerrainManifest, "pointsOfInterest"> {
  const listed = points.pointsOfInterest();

  return listed.length === 0 ? {} : { pointsOfInterest: listed };
}

export function loadTerrainManifest(
  model: TerrainModel,
  manifest: TerrainManifest
): void {
  const { terrain } = model;
  const listed = new Set<string>();
  const chunks = manifest.chunks.map((chunk) => {
    const coord = new ChunkCoord(chunk.x, chunk.z);
    if (listed.has(coord.key)) {
      throw new InvalidEntryError("chunk", coord.key, "is listed twice");
    }
    listed.add(coord.key);

    const heights = chunk.heights === undefined ?
      new Float32Array(chunkSampleCount(chunk.tier ?? 1)) :
      chunkHeightsOrThrow(chunk.heights, coord);

    return {
      coord,
      heights,
      splat: chunk.splat === undefined ? undefined : splatOrThrow(chunk.splat, coord),
      holes: chunk.holes === undefined ? undefined : holesOrThrow(chunk.holes, coord, heights)
    };
  });

  const materials = loadedMaterials(manifest);
  const points = loadedPointsOfInterest(manifest);
  terrain.clear();
  for (const { coord, heights, splat, holes } of chunks) {
    terrain.addChunk(coord, heights, splat, holes);
  }
  model.materials.load(materials.materials(), materials.textureSize);
  model.pointsOfInterest.load(points.pointsOfInterest());
}

export function loadTerrainSnapshot(
  model: TerrainModel,
  snapshot: TerrainSnapshot
): void {
  const { terrain } = model;
  const chunks = snapshot.chunks.map((chunk) => {
    const coord = new ChunkCoord(chunk.x, chunk.z);
    const materials = chunk.materials === undefined ?
      undefined :
      materialsOrThrow(chunk.materials, coord);
    if (chunk.heights !== undefined) {
      const heights = chunkHeightsOrThrow(chunk.heights, coord);

      return {
        coord,
        materials,
        heights,
        splat: chunk.splat === undefined ? undefined : splatOrThrow(chunk.splat, coord),
        holes: chunk.holes === undefined ? undefined : holesOrThrow(chunk.holes, coord, heights)
      };
    }

    return {
      coord,
      materials,
      overview: chunk.overview === undefined ?
        new Float32Array(OVERVIEW_SAMPLE_COUNT) :
        decodedOrThrow(chunk.overview, OVERVIEW_SAMPLE_COUNT, coord)
    };
  });

  const materials = loadedMaterials(snapshot);
  const points = loadedPointsOfInterest(snapshot);
  terrain.clear();
  for (const chunk of chunks) {
    if ("heights" in chunk) {
      terrain.addChunk(chunk.coord, chunk.heights, chunk.splat, chunk.holes);
      if (chunk.splat === undefined && chunk.materials !== undefined) {
        terrain.overview.writeMaterials(chunk.coord, chunk.materials);
      }
    }
    else {
      terrain.addUnloadedChunk(chunk.coord, chunk.overview, chunk.materials);
    }
  }
  model.materials.load(materials.materials(), materials.textureSize);
  model.pointsOfInterest.load(points.pointsOfInterest());
}

function loadedPointsOfInterest(
  { pointsOfInterest = [] }: TerrainManifest
): TerrainPointsOfInterest {
  const loaded = new TerrainPointsOfInterest();
  loaded.load(pointsOfInterest);

  return loaded;
}

export function loadedChunkEntry(
  chunk: TerrainChunk
): LoadedChunkEntry {
  return {
    x: chunk.coord.x,
    z: chunk.coord.z,
    heights: encodeHeightBytes(chunk.copyHeights()),
    splat: encodeSplatBytes(chunk.splat.copy()),
    ...(chunk.holes.empty ? {} : { holes: chunk.holes.copy() })
  };
}

function overviewEntry(
  terrain: TerrainReader,
  { coord, samples, materials }: OverviewChunk
): ChunkEntry {
  const chunk = terrain.chunk(coord);
  const tier = chunk?.tier ?? 1;

  return {
    x: coord.x,
    z: coord.z,
    overview: encodeHeightBytes(samples),
    materials,
    ...(chunk === undefined || chunk.holes.empty ? {} : { hasHoles: true }),
    ...(tier === 1 ? {} : { tier })
  };
}

function chunkHeightsOrThrow(
  encoded: Uint8Array,
  coord: ChunkCoord
): Float32Array {
  const heights = decodeChunkHeightBytes(encoded);
  if (heights === null) {
    throw new InvalidEntryError("chunk", coord.key, "has invalid heights");
  }

  return heights;
}

function holesOrThrow(
  encoded: Uint8Array,
  coord: ChunkCoord,
  heights: Float32Array
): Uint8Array {
  const tier = tierOfSampleCount(heights.length);
  const holes = tier === null ? null : decodeHoles(encoded, holeBytes(tier));
  if (holes === null) {
    throw new InvalidEntryError("chunk", coord.key, "has an invalid hole mask");
  }

  return holes;
}

function splatOrThrow(
  encoded: Uint8Array,
  coord: ChunkCoord
): SplatTexels {
  const splat = decodeSplatBytes(encoded);
  if (splat === null) {
    throw new InvalidEntryError("chunk", coord.key, "has an invalid splat map");
  }

  return splat;
}

function materialsOrThrow(
  encoded: Uint8Array,
  coord: ChunkCoord
): Uint8Array {
  const materials = decodeMaterials(encoded);
  if (materials === null) {
    throw new InvalidEntryError("chunk", coord.key, "has invalid overview materials");
  }

  return materials;
}

function loadedMaterials(
  { materials = [GROUND_MATERIAL], textureSize = DEFAULT_MATERIAL_TEXTURE_SIZE }: TerrainManifest
): TerrainMaterials {
  const loaded = new TerrainMaterials();
  loaded.load(materials, textureSize);

  return loaded;
}

function decodedOrThrow(
  encoded: Uint8Array,
  length: number,
  coord: ChunkCoord
): Float32Array {
  const decoded = decodeHeightBytes(encoded, length);
  if (decoded === null) {
    throw new InvalidEntryError("chunk", coord.key, "has invalid heights");
  }

  return decoded;
}
