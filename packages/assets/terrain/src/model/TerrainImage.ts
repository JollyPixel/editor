// Import Third-party Dependencies
import {
  ChunkCoord,
  encodeHeightBytes,
  type ChunkEntry,
  type ChunkKey,
  type PointOfInterestData,
  type TerrainCliff,
  type TerrainManifest,
  type TerrainMaterialData,
  type TerrainReader,
  type TerrainTextureSize
} from "@jolly-pixel/terrain.renderer";

export interface ChunkImage {
  readonly x: number;
  readonly z: number;
  /**
   * The chunk's encoded heights, or `null` when it is unloaded or absent.
   */
  readonly heights: Uint8Array | null;
  /**
   * The encoded splat map of a loaded chunk.
   */
  readonly splat?: Uint8Array;
  /**
   * The encoded hole mask of a loaded chunk that has holes.
   */
  readonly holes?: Uint8Array;
  /**
   * The encoded overview samples of an unloaded chunk.
   */
  readonly overview?: Uint8Array;
  /**
   * The encoded overview materials of an unloaded chunk.
   */
  readonly materials?: Uint8Array;
}

export interface MaterialImage {
  readonly id: string;
  /**
   * The material before the change, or `null` when it did not exist.
   */
  readonly material: TerrainMaterialData | null;
}

export interface PointOfInterestImage {
  readonly id: string;
  /**
   * The point of interest before the change, or `null` when it did not exist.
   */
  readonly poi: PointOfInterestData | null;
}

export interface TerrainImage {
  readonly chunks: readonly ChunkImage[];
  readonly materials: readonly MaterialImage[];
  /**
   * The texture size before the change, or `null` when it did not change.
   */
  readonly textureSize: TerrainTextureSize | null;
  /**
   * The cliff material before the change, or `null` when it did not change.
   */
  readonly cliff: TerrainCliff | null;
  readonly pointsOfInterest: readonly PointOfInterestImage[];
}

export function chunkImage(
  terrain: TerrainReader,
  coord: ChunkCoord
): ChunkImage {
  const chunk = terrain.chunk(coord);
  if (chunk !== undefined) {
    return chunk.contents().encode();
  }

  const { x, z } = coord;
  const overview = terrain.overview.samples(coord);
  const materials = terrain.overview.materials(coord);

  return overview === undefined || materials === undefined ?
    { x, z, heights: null } :
    { x, z, heights: null, overview: encodeHeightBytes(overview), materials };
}

export function restoreImages(
  snapshot: TerrainManifest,
  images: readonly TerrainImage[]
): TerrainManifest {
  const chunks = new Map<ChunkKey, ChunkEntry>(
    snapshot.chunks.map((chunk) => [new ChunkCoord(chunk.x, chunk.z).key, chunk])
  );
  const materials = new Map(
    (snapshot.materials ?? []).map((material) => [material.id, material])
  );
  const points = new Map(
    (snapshot.pointsOfInterest ?? []).map((point) => [point.id, point])
  );
  let { textureSize, cliff } = snapshot;
  for (const image of [...images].reverse()) {
    for (const { heights, ...entry } of image.chunks) {
      const { key } = new ChunkCoord(entry.x, entry.z);
      if (heights !== null) {
        chunks.set(key, { ...entry, heights });
      }
      else if (entry.overview === undefined) {
        chunks.delete(key);
      }
      else if (chunks.get(key)?.heights === undefined) {
        chunks.set(key, entry);
      }
    }
    for (const { id, material } of image.materials) {
      if (material === null) {
        materials.delete(id);
      }
      else {
        materials.set(id, material);
      }
    }
    for (const { id, poi } of image.pointsOfInterest) {
      if (poi === null) {
        points.delete(id);
      }
      else {
        points.set(id, poi);
      }
    }
    textureSize = image.textureSize ?? textureSize;
    cliff = image.cliff ?? cliff;
  }

  return {
    chunks: [...chunks.values()],
    materials: [...materials.values()].sort((left, right) => left.slot - right.slot),
    textureSize,
    ...(cliff === undefined ? {} : { cliff }),
    ...(points.size === 0 ? {} : { pointsOfInterest: [...points.values()] })
  };
}
