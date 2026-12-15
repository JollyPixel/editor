// Import Third-party Dependencies
import {
  ChunkCoord,
  InvalidTerrainEntryError,
  type ChunkEntry,
  type TerrainManifest
} from "@jolly-pixel/terrain.renderer";
import {
  decodeBase64,
  encodeBase64
} from "@jolly-pixel/utils";
import * as z from "zod/mini";

// Import Internal Dependencies
import { buildManifestSchema } from "../model/TerrainManifest.schema.ts";

// CONSTANTS
export const TERRAIN_FILE_VERSION = 1;

export const terrainFileSchema = z.extend(buildManifestSchema(z.string()), {
  version: z.literal(TERRAIN_FILE_VERSION)
});

export type TerrainFile = z.infer<typeof terrainFileSchema>;
type ChunkFileEntry = TerrainFile["chunks"][number];

export function terrainFile(
  manifest: TerrainManifest
): TerrainFile {
  return {
    version: TERRAIN_FILE_VERSION,
    ...manifest,
    chunks: manifest.chunks.map((chunk): ChunkFileEntry => {
      const { overview, materials, heights, splat, holes, ...entry } = chunk;

      return {
        ...entry,
        ...(overview === undefined ? {} : { overview: encodeBase64(overview) }),
        ...(materials === undefined ? {} : { materials: encodeBase64(materials) }),
        ...(heights === undefined ? {} : { heights: encodeBase64(heights) }),
        ...(splat === undefined ? {} : { splat: encodeBase64(splat) }),
        ...(holes === undefined ? {} : { holes: encodeBase64(holes) })
      };
    })
  };
}

export function terrainFileManifest(
  { version: _version, ...file }: TerrainFile
): TerrainManifest {
  return {
    ...file,
    chunks: file.chunks.map((chunk): ChunkEntry => {
      const { overview, materials, heights, splat, holes, ...entry } = chunk;
      const coord = new ChunkCoord(entry.x, entry.z);

      return {
        ...entry,
        ...(overview === undefined ? {} : { overview: bytesOrThrow(overview, coord) }),
        ...(materials === undefined ? {} : { materials: bytesOrThrow(materials, coord) }),
        ...(heights === undefined ? {} : { heights: bytesOrThrow(heights, coord) }),
        ...(splat === undefined ? {} : { splat: bytesOrThrow(splat, coord) }),
        ...(holes === undefined ? {} : { holes: bytesOrThrow(holes, coord) })
      };
    })
  };
}

function bytesOrThrow(
  encoded: string,
  coord: ChunkCoord
): Uint8Array {
  const bytes = decodeBase64(encoded);
  if (bytes === null) {
    throw new InvalidTerrainEntryError("chunk", coord.key, "holds invalid base64");
  }

  return bytes;
}
