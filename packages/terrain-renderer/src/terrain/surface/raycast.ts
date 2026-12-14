// Import Third-party Dependencies
import {
  clamp,
  vec3,
  type Vec3,
  type Vector3Like
} from "@jolly-pixel/math";

// Import Internal Dependencies
import type { TerrainChunk } from "../chunk/TerrainChunk.ts";
import { CHUNK_SAMPLES } from "../grid/ChunkCoord.ts";
import type { TerrainReader } from "../Terrain.ts";
import {
  ChunkQuads,
  type Triangle
} from "./ChunkQuads.ts";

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
