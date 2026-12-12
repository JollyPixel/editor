// Import Third-party Dependencies
import type {
  BodyDesc,
  BodyKind,
  ColliderDesc,
  PhysicsBody,
  PhysicsCollider,
  PhysicsWorld,
  QuaternionLike,
  Vector3Like
} from "@jolly-pixel/physics";
import * as THREE from "three";

// Import Internal Dependencies
import {
  PhysicsVoxelCollider,
  type PhysicsVoxelColliderOptions,
  type VoxelChunkCollision
} from "../../src/view/collision/index.ts";
import { VoxelChunk } from "../../src/document/world/index.ts";
import {
  type BlockDefinition,
  BlockRegistry
} from "../../src/document/blocks/index.ts";
import { BlockShapeRegistry } from "../../src/document/blocks/shape/index.ts";
import {
  FACES,
  type FACE
} from "../../src/document/geometry/faceDirection.ts";
import { writeChunkVoxel } from "./voxelEntry.ts";

// CONSTANTS
const kNoGeometries = new Map();
const kA = new THREE.Vector3();
const kB = new THREE.Vector3();
const kC = new THREE.Vector3();

export type Cell = [number, number, number, number?, number?];

export interface RecordedDesc {
  hx?: number;
  hy?: number;
  hz?: number;
  vertices?: Float32Array;
  indices?: Uint32Array;
  translation: Vector3Like | null;
}

function recordDesc(
  { shape, offset }: ColliderDesc
): RecordedDesc {
  const translation = offset ?? null;

  switch (shape.type) {
    case "box":
      return {
        hx: shape.halfExtents.x,
        hy: shape.halfExtents.y,
        hz: shape.halfExtents.z,
        translation
      };
    case "trimesh":
      return {
        vertices: shape.vertices,
        indices: shape.indices,
        translation
      };
    default:
      throw new TypeError(`The voxel collider never attaches a ${shape.type}.`);
  }
}

export class RecordedBody implements PhysicsBody {
  readonly kind: BodyKind;
  readonly position: Vector3Like;
  readonly rotation: QuaternionLike;
  linearVelocity: Vector3Like = { x: 0, y: 0, z: 0 };
  angularVelocity: Vector3Like = { x: 0, y: 0, z: 0 };

  #world: RecordingWorld;

  constructor(
    world: RecordingWorld,
    desc: BodyDesc
  ) {
    this.kind = desc.kind;
    this.position = { ...desc.position ?? { x: 0, y: 0, z: 0 } };
    this.rotation = { ...desc.rotation ?? { x: 0, y: 0, z: 0, w: 1 } };
    this.#world = world;
  }

  teleport(): void {
    return;
  }

  moveTo(): void {
    return;
  }

  applyImpulse(): void {
    return;
  }

  applyForce(): void {
    return;
  }

  attach(
    desc: ColliderDesc
  ): PhysicsCollider {
    this.#world.colliderCalls.push({ desc: recordDesc(desc), parent: this });

    return {
      body: this,
      sensor: false,
      detach: () => undefined
    };
  }

  remove(): void {
    this.#world.removedBodies.push(this);
  }
}

export class RecordingWorld implements Pick<PhysicsWorld, "createBody"> {
  readonly rigidBodies: RecordedBody[] = [];
  readonly colliderCalls: { desc: RecordedDesc; parent: RecordedBody; }[] = [];
  readonly removedBodies: RecordedBody[] = [];

  get liveBodies(): RecordedBody[] {
    return this.rigidBodies.filter((body) => !this.removedBodies.includes(body));
  }

  createBody(
    desc: BodyDesc
  ): RecordedBody {
    const body = new RecordedBody(this, desc);
    this.rigidBodies.push(body);

    return body;
  }
}

export function makeCollider(
  blocks: BlockDefinition[] = [],
  placement?: PhysicsVoxelColliderOptions["placement"]
) {
  const world = new RecordingWorld();
  const shapeRegistry = BlockShapeRegistry.createDefault();
  const collider = new PhysicsVoxelCollider({
    world,
    blockRegistry: new BlockRegistry(blocks),
    shapeRegistry,
    placement
  });

  return { collider, world, shapeRegistry };
}

export function makeChunk(
  cells: Cell[],
  size = 4,
  coords: [number, number, number] = [0, 0, 0]
): VoxelChunk {
  const chunk = new VoxelChunk(coords, size);
  for (const [x, y, z, blockId = 1, transform = 0] of cells) {
    writeChunkVoxel(chunk, [x, y, z], { blockId, transform });
  }

  return chunk;
}

export function createCollision(
  chunks: VoxelChunk | VoxelChunk[],
  origin = { x: 0, y: 0, z: 0 },
  neighbours: Partial<Record<FACE, VoxelChunk[]>> = {}
): VoxelChunkCollision {
  return {
    origin,
    chunks: Array.isArray(chunks) ? chunks : [chunks],
    neighbours: FACES.map((face) => neighbours[face] ?? []),
    geometries: kNoGeometries
  };
}

export interface SurfaceMeasure {
  triangles: number;
  vertices: number;
  area: number;
  volume: number;
  min: [number, number, number];
  max: [number, number, number];
  welded: boolean;
}

export function measureSurface(
  desc: RecordedDesc
): SurfaceMeasure {
  const { vertices, indices } = desc;
  if (!vertices || !indices) {
    throw new TypeError("The voxel collider should attach a trimesh.");
  }

  let area = 0;
  let volume = 0;
  for (let index = 0; index < indices.length; index += 3) {
    kA.fromArray(vertices, indices[index] * 3);
    kB.fromArray(vertices, indices[index + 1] * 3);
    kC.fromArray(vertices, indices[index + 2] * 3);
    volume += kA.dot(kB.clone().cross(kC)) / 6;
    area += kB.sub(kA).cross(kC.sub(kA)).length() / 2;
  }

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const positions = new Set<string>();
  for (let index = 0; index < vertices.length; index += 3) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], vertices[index + axis]);
      max[axis] = Math.max(max[axis], vertices[index + axis]);
    }
    positions.add(vertices.slice(index, index + 3).join(","));
  }

  return {
    triangles: indices.length / 3,
    vertices: vertices.length / 3,
    area: round(area),
    volume: round(volume),
    min,
    max,
    welded: positions.size === vertices.length / 3
  };
}

function round(
  value: number
): number {
  return Math.round(value * 1e6) / 1e6;
}
