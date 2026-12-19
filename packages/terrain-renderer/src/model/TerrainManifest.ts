// Import Internal Dependencies
import {
  decodeHeightBytes,
  encodeHeightBytes
} from "../terrain/channel/heights.ts";
import { ChunkContents } from "../terrain/chunk/ChunkContents.ts";
import type { TerrainChunk } from "../terrain/chunk/TerrainChunk.ts";
import { ChunkCoord } from "../terrain/grid/ChunkCoord.ts";
import type { ChunkTier } from "../terrain/grid/ChunkGrid.ts";
import { OVERVIEW_SAMPLE_COUNT } from "../terrain/grid/overviewGrid.ts";
import type { OverviewChunk } from "../terrain/OverviewMap.ts";
import {
  decodeOverviewDetail,
  encodeOverviewDetail,
  type EncodedOverviewDetail
} from "../terrain/overviewDetailEntry.ts";
import type { Terrain } from "../terrain/Terrain.ts";
import { InvalidTerrainEntryError } from "./errors/InvalidTerrainEntryError.ts";
import {
  DEFAULT_MATERIAL_TEXTURE_SIZE,
  DEFAULT_TERRAIN_CLIFF,
  GROUND_MATERIAL,
  sameCliff,
  TerrainMaterials,
  type TerrainCliff,
  type TerrainMaterialData,
  type TerrainTextureSize
} from "./TerrainMaterials.ts";
import type {
  TerrainModel,
  TerrainModelReader
} from "./TerrainModel.ts";
import {
  TerrainPointsOfInterest,
  type PointOfInterestData
} from "./TerrainPointsOfInterest.ts";

// CONSTANTS
const kInvalidContents = "has invalid heights, splat or holes";

export interface ChunkEntry {
  x: number;
  z: number;
  overview?: Uint8Array;
  materials?: Uint8Array;
  detail?: EncodedOverviewDetail;
  heights?: Uint8Array;
  splat?: Uint8Array;
  holes?: Uint8Array;
  hasHoles?: true;
  tier?: Exclude<ChunkTier, 1>;
}

export interface TerrainManifest {
  chunks: ChunkEntry[];
  materials?: TerrainMaterialData[];
  textureSize?: TerrainTextureSize;
  cliff?: TerrainCliff;
  pointsOfInterest?: PointOfInterestData[];
}

type ChunkLoader = (
  entry: ChunkEntry,
  coord: ChunkCoord
) => (terrain: Terrain) => void;

export function terrainSnapshot(
  model: TerrainModelReader
): TerrainManifest {
  return capture(model, (overview, chunk) => (
    chunk === undefined ? overviewEntry(overview, chunk) : chunk.contents().encode()
  ));
}

export function terrainManifest(
  model: TerrainModelReader
): TerrainManifest {
  return capture(model, overviewEntry);
}

export function loadTerrainManifest(
  model: TerrainModel,
  manifest: TerrainManifest
): void {
  load(model, manifest, (entry, coord) => {
    const contents = present(ChunkContents.decode(coord, entry), coord, kInvalidContents);

    return (terrain) => terrain.addChunk(coord, contents);
  });
}

export function loadTerrainSnapshot(
  model: TerrainModel,
  snapshot: TerrainManifest
): void {
  load(model, snapshot, (entry, coord) => {
    const { overview, materials } = entry;
    if (materials !== undefined && materials.length !== OVERVIEW_SAMPLE_COUNT) {
      throw new InvalidTerrainEntryError("chunk", coord.key, "has invalid overview materials");
    }
    if (entry.heights === undefined) {
      const samples = overview === undefined ?
        new Float32Array(OVERVIEW_SAMPLE_COUNT) :
        present(decodeHeightBytes(overview, OVERVIEW_SAMPLE_COUNT), coord, "has invalid heights");

      const detail = decodeOverviewDetail(entry.detail);

      return (terrain) => terrain.addUnloadedChunk(coord, samples, materials, detail);
    }

    const contents = present(ChunkContents.decode(coord, entry), coord, kInvalidContents);

    return (terrain) => {
      terrain.addChunk(coord, contents);
      if (entry.splat === undefined && materials !== undefined) {
        terrain.overview.writeMaterials(coord, materials);
      }
    };
  });
}

function capture(
  { terrain, materials, pointsOfInterest }: TerrainModelReader,
  entry: (overview: OverviewChunk, chunk: TerrainChunk | undefined) => ChunkEntry
): TerrainManifest {
  const points = pointsOfInterest.pointsOfInterest();
  const { cliff } = materials;

  return {
    chunks: Array.from(
      terrain.overview.entries(),
      (overview) => entry(overview, terrain.chunk(overview.coord))
    ),
    materials: materials.materials(),
    textureSize: materials.textureSize,
    ...(sameCliff(cliff, DEFAULT_TERRAIN_CLIFF) ? {} : { cliff }),
    ...(points.length === 0 ? {} : { pointsOfInterest: points })
  };
}

function overviewEntry(
  { coord, samples, materials, detail }: OverviewChunk,
  chunk: TerrainChunk | undefined
): ChunkEntry {
  const tier = chunk?.tier ?? 1;

  return {
    x: coord.x,
    z: coord.z,
    overview: encodeHeightBytes(samples),
    materials,
    ...encodeOverviewDetail(detail),
    ...(chunk === undefined || chunk.holes.empty ? {} : { hasHoles: true }),
    ...(tier === 1 ? {} : { tier })
  };
}

function load(
  model: TerrainModel,
  manifest: TerrainManifest,
  loadChunk: ChunkLoader
): void {
  const listed = new Set<string>();
  const placements = manifest.chunks.map((entry) => {
    const coord = new ChunkCoord(entry.x, entry.z);
    if (listed.has(coord.key)) {
      throw new InvalidTerrainEntryError("chunk", coord.key, "is listed twice");
    }
    listed.add(coord.key);

    return loadChunk(entry, coord);
  });
  const materials = new TerrainMaterials();
  materials.load(
    manifest.materials ?? [GROUND_MATERIAL],
    manifest.textureSize ?? DEFAULT_MATERIAL_TEXTURE_SIZE,
    manifest.cliff ?? DEFAULT_TERRAIN_CLIFF
  );
  const points = new TerrainPointsOfInterest();
  points.load(manifest.pointsOfInterest ?? []);

  model.terrain.clear();
  for (const place of placements) {
    place(model.terrain);
  }
  model.materials.load(materials.materials(), materials.textureSize, materials.cliff);
  model.pointsOfInterest.load(points.pointsOfInterest());
}

function present<TValue>(
  decoded: TValue | null,
  coord: ChunkCoord,
  reason: string
): TValue {
  if (decoded === null) {
    throw new InvalidTerrainEntryError("chunk", coord.key, reason);
  }

  return decoded;
}
