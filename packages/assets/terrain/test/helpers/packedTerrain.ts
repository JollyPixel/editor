// Import Third-party Dependencies
import {
  CHUNK_SAMPLE_COUNT,
  ChunkCoord,
  HOLE_BYTES,
  SPLAT_TEXEL_COUNT,
  SplatTexels,
  TerrainModel,
  type TerrainMaterialData
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { TerrainPack } from "#src/asset/TerrainPack.ts";

export function stripModel(
  length: number,
  materials: readonly TerrainMaterialData[] = []
): TerrainModel {
  const model = new TerrainModel();
  for (let x = 0; x < length; x++) {
    model.terrain.addChunk(new ChunkCoord(x, 0), {
      heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(x),
      splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, x % 2),
      holes: x === 1 ? new Uint8Array(HOLE_BYTES).fill(1) : undefined
    });
  }
  model.materials.load([...materials], 512);

  return model;
}

export function packedStrip(
  length: number,
  materials: readonly TerrainMaterialData[] = []
): TerrainPack {
  return TerrainPack.parse(
    TerrainPack.capture(stripModel(length, materials)).toBytes()
  );
}
