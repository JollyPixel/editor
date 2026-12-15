// Import Third-party Dependencies
import type { AssetArchive } from "@jolly-pixel/asset-server";
import {
  TERRAIN_KIND,
  terrainAssetKind
} from "@jolly-pixel/asset.terrain";
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  SPLAT_TEXELS,
  TerrainModel,
  type SamplePoint,
  type TerrainChunk
} from "@jolly-pixel/terrain.renderer";

// CONSTANTS
const kTexelsPerSample = SPLAT_TEXELS / CHUNK_SAMPLES;

export interface LandmarkRow {
  height: number;
  material: string;
  hole: boolean;
}

export interface MaterialRow {
  name: string;
  albedo: string | null;
}

export interface PointOfInterestRow {
  name: string;
  chunks: string[];
}

export interface TerrainExpectation {
  chunks: Record<string, number>;
  landmarks: Record<string, LandmarkRow>;
  materials: MaterialRow[];
  pointsOfInterest: PointOfInterestRow[];
}

export class TerrainArchive {
  readonly #model = new TerrainModel();

  constructor(
    archive: AssetArchive
  ) {
    const asset = archive.assets.find(({ kind }) => kind === TERRAIN_KIND);
    if (asset === undefined) {
      throw new Error("The archive holds no terrain.");
    }

    const kind = terrainAssetKind();
    kind.load(this.#model, asset.data);
    for (const [partId, content] of asset.partData ?? []) {
      kind.parts?.load(this.#model, partId, content);
    }
  }

  describe(
    landmarks: Readonly<Record<string, SamplePoint>>
  ): TerrainExpectation {
    const { terrain, materials, pointsOfInterest } = this.#model;

    return {
      chunks: Object.fromEntries(
        Array.from(terrain.chunks(), ({ coord, tier }) => [coord.key, tier])
      ),
      landmarks: Object.fromEntries(
        Object.entries(landmarks).map(([name, point]) => [name, this.#landmark(point)])
      ),
      materials: materials.materials().map(({ name, albedo }) => {
        return {
          name,
          albedo: albedo?.kind ?? null
        };
      }),
      pointsOfInterest: pointsOfInterest.pointsOfInterest().map(({ name, chunks }) => {
        return {
          name,
          chunks: chunks.map(({ x, z }) => new ChunkCoord(x, z).key)
        };
      })
    };
  }

  #landmark(
    { x, z }: SamplePoint
  ): LandmarkRow {
    const { terrain } = this.#model;
    const chunk = terrain.chunk(ChunkCoord.containing(x, z));
    if (chunk === undefined) {
      throw new Error(`The terrain has no chunk at ${x}, ${z}.`);
    }
    const localX = x - chunk.coord.x * CHUNK_SAMPLES;
    const localZ = z - chunk.coord.z * CHUNK_SAMPLES;

    return {
      height: Math.round(terrain.sampleAt(x, z)) + 0,
      material: this.#materialName(chunk, localX, localZ),
      hole: chunk.holes.isHole(
        Math.floor(localX * chunk.tier),
        Math.floor(localZ * chunk.tier)
      )
    };
  }

  #materialName(
    chunk: TerrainChunk,
    localX: number,
    localZ: number
  ): string {
    const slot = chunk.splat.dominantSlot(
      Math.floor(localX * kTexelsPerSample),
      Math.floor(localZ * kTexelsPerSample)
    );
    const material = this.#model.materials.materials().find((candidate) => candidate.slot === slot);

    return material?.name ?? `missing:${slot}`;
  }
}
