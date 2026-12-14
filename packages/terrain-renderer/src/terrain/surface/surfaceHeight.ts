// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord
} from "../grid/ChunkCoord.ts";
import {
  quadDiagonal,
  type QuadDiagonal
} from "../grid/quadDiagonal.ts";
import type { SampleBlock } from "../sampling/SampleBlock.ts";
import type { TerrainReader } from "../Terrain.ts";
import { refinedCorner } from "./ChunkQuads.ts";

export function surfaceHeight(
  terrain: TerrainReader,
  x: number,
  z: number
): number | null {
  const quadX = Math.floor(x);
  const quadZ = Math.floor(z);
  const coord = ChunkCoord.containing(quadX, quadZ);
  const chunk = terrain.chunk(coord);
  if (chunk === undefined) {
    return null;
  }

  const origin = coord.originSample;
  if (chunk.tier !== 1) {
    const gridX = (x - origin.x) * chunk.tier;
    const gridZ = (z - origin.z) * chunk.tier;
    const cellX = Math.floor(gridX);
    const cellZ = Math.floor(gridZ);

    return triangleHeight(
      (dx, dz) => refinedCorner(terrain, chunk, cellX + dx, cellZ + dz),
      quadDiagonal(cellX, cellZ),
      gridX - cellX,
      gridZ - cellZ
    );
  }

  const sampler: Pick<SampleBlock, "height"> =
    quadX + 1 - origin.x < CHUNK_SAMPLES && quadZ + 1 - origin.z < CHUNK_SAMPLES ?
      terrain.sampleBlock(coord) :
      { height: (sampleX, sampleZ) => terrain.sampleAt(sampleX, sampleZ) };

  return triangleHeight(
    (dx, dz) => sampler.height(quadX + dx, quadZ + dz),
    quadDiagonal(quadX, quadZ),
    x - quadX,
    z - quadZ
  );
}

function triangleHeight(
  corner: (dx: number, dz: number) => number,
  diagonal: QuadDiagonal,
  fx: number,
  fz: number
): number {
  const h00 = corner(0, 0);
  const h10 = corner(1, 0);
  const h01 = corner(0, 1);
  const h11 = corner(1, 1);
  if (diagonal === "main") {
    return fx >= fz ?
      h00 + fx * (h10 - h00) + fz * (h11 - h10) :
      h00 + fz * (h01 - h00) + fx * (h11 - h01);
  }

  return fx + fz <= 1 ?
    h00 + fx * (h10 - h00) + fz * (h01 - h00) :
    h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
}
