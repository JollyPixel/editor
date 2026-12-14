// Import Third-party Dependencies
import {
  clamp,
  lerp,
  vec3,
  type Vec3,
  type Vector3Like
} from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord
} from "./ChunkCoord.ts";
import { pointHeight } from "./pointHeight.ts";
import {
  quadDiagonal,
  type QuadDiagonal
} from "./quadDiagonal.ts";
import type { SampleBlock } from "./SampleBlock.ts";
import type {
  HeightRange,
  TerrainChunk
} from "./TerrainChunk.ts";
import type { TerrainReader } from "./Terrain.ts";

// CONSTANTS
const kEdgeTolerance = 1e-9;
const kEdge1 = vec3.create();
const kEdge2 = vec3.create();
const kToOrigin = vec3.create();
const kP = vec3.create();
const kQ = vec3.create();
const kNormal = vec3.create();
const kPoint = vec3.create();

export interface TerrainRay {
  readonly origin: Readonly<Vector3Like>;
  /**
   * Unit vector; the hit distance is measured along it.
   */
  readonly direction: Readonly<Vector3Like>;
}

export interface TerrainHit {
  readonly point: Vector3Like;
  /**
   * Unit normal of the triangle hit, pointing up.
   */
  readonly normal: Vector3Like;
  readonly distance: number;
}

export interface RaycastOptions {
  readonly maxDistance?: number;
  /**
   * Hit the heights kept under hole quads instead of passing through them.
   */
  readonly hitHoles?: boolean;
}

type Triangle = readonly [Vec3, Vec3, Vec3];

interface RayVectors {
  readonly origin: Readonly<Vec3>;
  readonly direction: Readonly<Vec3>;
}

interface RayInterval {
  readonly enter: number;
  readonly exit: number;
}

interface ChunkSpan extends RayInterval {
  readonly quads: ChunkQuads;
}

class ChunkQuads {
  readonly chunk: TerrainChunk;

  #terrain: TerrainReader;
  #blocks: readonly SampleBlock[];
  #corners: readonly [Vec3, Vec3, Vec3, Vec3];
  #main: readonly Triangle[];
  #anti: readonly Triangle[];

  constructor(
    terrain: TerrainReader,
    chunk: TerrainChunk
  ) {
    const { x, z } = chunk.coord;
    this.chunk = chunk;
    this.#terrain = terrain;
    this.#blocks = [[0, 0], [1, 0], [0, 1], [1, 1]].map(
      ([dx, dz]) => terrain.sampleBlock(new ChunkCoord(x + dx, z + dz))
    );
    const c00 = vec3.create();
    const c10 = vec3.create();
    const c01 = vec3.create();
    const c11 = vec3.create();
    this.#corners = [c00, c10, c01, c11];
    this.#main = [[c00, c10, c11], [c00, c11, c01]];
    this.#anti = [[c00, c10, c01], [c10, c11, c01]];
  }

  get heightRange(): HeightRange {
    let min = Infinity;
    let max = -Infinity;
    for (const block of this.#blocks) {
      const range = block.heightRange;
      if (range !== null) {
        min = Math.min(min, range.min);
        max = Math.max(max, range.max);
      }
    }

    return { min, max };
  }

  triangles(
    gridX: number,
    gridZ: number
  ): readonly Triangle[] {
    const [c00, c10, c01, c11] = this.#corners;
    this.#place(c00, gridX, gridZ);
    this.#place(c10, gridX + 1, gridZ);
    this.#place(c01, gridX, gridZ + 1);
    this.#place(c11, gridX + 1, gridZ + 1);

    return quadDiagonal(gridX, gridZ) === "main" ? this.#main : this.#anti;
  }

  #place(
    corner: Vec3,
    gridX: number,
    gridZ: number
  ): void {
    const { tier } = this.chunk;
    const origin = this.chunk.coord.originSample;
    corner[0] = origin.x + gridX / tier;
    corner[2] = origin.z + gridZ / tier;
    if (tier === 1) {
      const block = (gridX < CHUNK_SAMPLES ? 0 : 1) + (gridZ < CHUNK_SAMPLES ? 0 : 2);
      corner[1] = this.#blocks[block].height(corner[0], corner[2]);
    }
    else {
      corner[1] = refinedCorner(this.#terrain, this.chunk, gridX, gridZ);
    }
  }
}

function refinedCorner(
  terrain: TerrainReader,
  chunk: TerrainChunk,
  gridX: number,
  gridZ: number
): number {
  const { tier, resolution } = chunk;
  const origin = chunk.coord.originSample;
  if (gridX >= resolution || gridZ >= resolution) {
    return pointHeight(terrain, origin.x + gridX / tier, origin.z + gridZ / tier);
  }

  const west = gridX === 0 ? coarserTier(terrain, chunk, -1, 0) : null;
  if (west !== null && gridZ % (tier / west) !== 0) {
    const step = tier / west;
    const first = gridZ - gridZ % step;

    return lerp(
      refinedCorner(terrain, chunk, 0, first),
      refinedCorner(terrain, chunk, 0, first + step),
      (gridZ - first) / step
    );
  }

  const south = gridZ === 0 ? coarserTier(terrain, chunk, 0, -1) : null;
  if (south !== null && gridX % (tier / south) !== 0) {
    const step = tier / south;
    const first = gridX - gridX % step;

    return lerp(
      refinedCorner(terrain, chunk, first, 0),
      refinedCorner(terrain, chunk, first + step, 0),
      (gridX - first) / step
    );
  }

  return chunk.sample(gridX, gridZ);
}

function coarserTier(
  terrain: TerrainReader,
  chunk: TerrainChunk,
  dx: number,
  dz: number
): number | null {
  const coord = new ChunkCoord(chunk.coord.x + dx, chunk.coord.z + dz);
  const tier = terrain.chunk(coord)?.tier ?? (terrain.knows(coord) ? 1 : null);

  return tier !== null && tier < chunk.tier ? tier : null;
}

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

export function raycastTerrain(
  terrain: TerrainReader,
  ray: TerrainRay,
  options: RaycastOptions = {}
): TerrainHit | null {
  const { maxDistance = Infinity, hitHoles = false } = options;
  const spans: ChunkSpan[] = [];
  for (const chunk of terrain.chunks()) {
    const footprint = footprintSpan(chunk, ray, maxDistance);
    if (footprint === null) {
      continue;
    }

    const quads = new ChunkQuads(terrain, chunk);
    const { min, max } = quads.heightRange;
    const span = clipSlab(footprint, ray.origin.y, ray.direction.y, min, max);
    if (span !== null) {
      spans.push({ quads, ...span });
    }
  }
  spans.sort((left, right) => left.enter - right.enter);

  const vectors: RayVectors = {
    origin: vec3.load(vec3.create(), ray.origin),
    direction: vec3.load(vec3.create(), ray.direction)
  };
  let nearest: TerrainHit | null = null;
  for (const span of spans) {
    if (nearest !== null && span.enter > nearest.distance) {
      break;
    }

    const hit = marchChunk(span, vectors, hitHoles);
    const closer = hit !== null && (nearest === null || hit.distance < nearest.distance);
    if (closer && hit.distance <= maxDistance) {
      nearest = hit;
    }
  }

  return nearest;
}

function footprintSpan(
  chunk: TerrainChunk,
  ray: TerrainRay,
  maxDistance: number
): RayInterval | null {
  const origin = chunk.coord.originSample;
  const alongX = clipSlab(
    { enter: 0, exit: maxDistance },
    ray.origin.x,
    ray.direction.x,
    origin.x,
    origin.x + CHUNK_SAMPLES
  );
  if (alongX === null) {
    return null;
  }

  return clipSlab(
    alongX,
    ray.origin.z,
    ray.direction.z,
    origin.z,
    origin.z + CHUNK_SAMPLES
  );
}

function clipSlab(
  interval: RayInterval,
  start: number,
  direction: number,
  min: number,
  max: number
): RayInterval | null {
  if (direction === 0) {
    return start < min || start > max ? null : interval;
  }

  const near = (min - start) / direction;
  const far = (max - start) / direction;
  const enter = Math.max(interval.enter, Math.min(near, far));
  const exit = Math.min(interval.exit, Math.max(near, far));

  return enter <= exit ? { enter, exit } : null;
}

function marchChunk(
  { quads, enter, exit }: ChunkSpan,
  ray: RayVectors,
  hitHoles: boolean
): TerrainHit | null {
  const { direction } = ray;
  const { chunk } = quads;
  const { tier, resolution } = chunk;
  const origin = chunk.coord.originSample;
  const start = {
    x: (ray.origin[0] - origin.x) * tier,
    z: (ray.origin[2] - origin.z) * tier
  };
  const along = { x: direction[0] * tier, z: direction[2] * tier };
  const last = resolution - 1;
  let quadX = clamp(Math.floor(start.x + along.x * enter), 0, last);
  let quadZ = clamp(Math.floor(start.z + along.z * enter), 0, last);
  const stepX = Math.sign(along.x);
  const stepZ = Math.sign(along.z);
  const deltaX = Math.abs(1 / along.x);
  const deltaZ = Math.abs(1 / along.z);
  let eastBlock = boundary(start.x, along.x, quadX);
  let northBlock = boundary(start.z, along.z, quadZ);

  while (quadX >= 0 && quadX <= last && quadZ >= 0 && quadZ <= last) {
    const solid = hitHoles || !chunk.holes.isHole(quadX, quadZ);
    const hit = solid ? hitQuad(quads.triangles(quadX, quadZ), ray) : null;
    if (hit !== null) {
      return hit;
    }
    if (Math.min(eastBlock, northBlock) > exit) {
      return null;
    }

    if (eastBlock < northBlock) {
      quadX += stepX;
      eastBlock += deltaX;
    }
    else {
      quadZ += stepZ;
      northBlock += deltaZ;
    }
  }

  return null;
}

function hitQuad(
  triangles: readonly Triangle[],
  ray: RayVectors
): TerrainHit | null {
  let nearest: TerrainHit | null = null;
  for (const triangle of triangles) {
    const hit = hitTriangle(ray, triangle);
    if (hit !== null && (nearest === null || hit.distance < nearest.distance)) {
      nearest = hit;
    }
  }

  return nearest;
}

function hitTriangle(
  { origin, direction }: RayVectors,
  [a, b, c]: Triangle
): TerrainHit | null {
  const edge1 = vec3.subtract(kEdge1, b, a);
  const edge2 = vec3.subtract(kEdge2, c, a);
  const p = vec3.cross(kP, direction, edge2);
  const determinant = vec3.dot(edge1, p);
  if (Math.abs(determinant) < 1e-12) {
    return null;
  }

  const toOrigin = vec3.subtract(kToOrigin, origin, a);
  const u = vec3.dot(toOrigin, p) / determinant;
  if (u < -kEdgeTolerance || u > 1 + kEdgeTolerance) {
    return null;
  }
  const q = vec3.cross(kQ, toOrigin, edge1);
  const v = vec3.dot(direction, q) / determinant;
  if (v < -kEdgeTolerance || u + v > 1 + kEdgeTolerance) {
    return null;
  }
  const distance = vec3.dot(edge2, q) / determinant;
  if (distance < 0) {
    return null;
  }

  const normal = vec3.cross(kNormal, edge2, edge1);
  const up = Math.sign(normal[1]);
  if (vec3.dot(direction, normal) * up >= 0) {
    return null;
  }
  vec3.normalize(normal, vec3.scale(normal, normal, up));
  const point = vec3.add(kPoint, origin, vec3.scale(kPoint, direction, distance));

  return {
    point: vec3.write({ x: 0, y: 0, z: 0 }, point),
    normal: vec3.write({ x: 0, y: 0, z: 0 }, normal),
    distance
  };
}

function boundary(
  start: number,
  direction: number,
  quad: number
): number {
  if (direction === 0) {
    return Infinity;
  }

  return ((direction > 0 ? quad + 1 : quad) - start) / direction;
}
