// Import Third-party Dependencies
import type {
  PhysicsBody,
  PhysicsWorld
} from "@jolly-pixel/physics";
import * as THREE from "three";

// Import Internal Dependencies
import type {
  ChunkCoord,
  ChunkKey
} from "../../terrain/grid/ChunkCoord.ts";
import { chunkTrimesh } from "../../terrain/surface/chunkTrimesh.ts";
import type { TerrainReader } from "../../terrain/Terrain.ts";

// CONSTANTS
const kUrgentRadius = 1;
const kRadius = 2;
const kRemoveRadius = kRadius + 1;

export interface TerrainColliderOptions {
  world: Pick<PhysicsWorld, "createBody">;
  terrain: TerrainReader;
  placement: Readonly<THREE.Matrix4>;
}

interface ChunkBody {
  readonly coord: ChunkCoord;
  readonly body: PhysicsBody | null;
}

export class TerrainCollider {
  #world: Pick<PhysicsWorld, "createBody">;
  #terrain: TerrainReader;
  #placement: Readonly<THREE.Matrix4>;
  #rotation = new THREE.Quaternion();
  #scale = new THREE.Vector3();
  #bodies = new Map<ChunkKey, ChunkBody>();

  constructor(
    options: TerrainColliderOptions
  ) {
    this.#world = options.world;
    this.#terrain = options.terrain;
    this.#placement = options.placement.clone();
    this.#placement.decompose(new THREE.Vector3(), this.#rotation, this.#scale);
  }

  follow(
    centre: ChunkCoord
  ): void {
    for (const [key, { coord, body }] of this.#bodies) {
      if (centre.ringDistanceTo(coord) > kRemoveRadius) {
        body?.remove();
        this.#bodies.delete(key);
      }
    }

    for (let radius = 0; radius <= kRadius; radius++) {
      for (const coord of centre.ring(radius)) {
        if (this.#build(coord) && radius > kUrgentRadius) {
          return;
        }
      }
    }
  }

  dispose(): void {
    for (const { body } of this.#bodies.values()) {
      body?.remove();
    }
    this.#bodies.clear();
  }

  #build(
    coord: ChunkCoord
  ): boolean {
    const chunk = this.#terrain.chunk(coord);
    if (chunk === undefined || this.#bodies.has(coord.key)) {
      return false;
    }

    const trimesh = chunkTrimesh(this.#terrain, chunk, this.#scale);
    let body: PhysicsBody | null = null;
    if (trimesh !== null) {
      const { x, z } = coord.originSample;
      const position = new THREE.Vector3(x, 0, z).applyMatrix4(this.#placement);
      body = this.#world.createBody({
        kind: "fixed",
        position: {
          x: position.x,
          y: position.y,
          z: position.z
        },
        rotation: {
          x: this.#rotation.x,
          y: this.#rotation.y,
          z: this.#rotation.z,
          w: this.#rotation.w
        }
      });
      body.attach({
        shape: {
          type: "trimesh",
          ...trimesh
        }
      });
    }
    this.#bodies.set(coord.key, { coord, body });

    return true;
  }
}
