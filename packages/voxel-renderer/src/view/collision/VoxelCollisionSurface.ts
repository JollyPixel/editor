// Import Third-party Dependencies
import type {
  ColliderDesc,
  Vector3Like
} from "@jolly-pixel/physics";

// Import Internal Dependencies
import type { VoxelChunkCollision } from "./VoxelCollider.ts";
import {
  CollisionPieces,
  type CollisionPiece
} from "./CollisionPieces.ts";
import { WeldedMesh } from "./WeldedMesh.ts";
import type { BlockRegistry } from "../../document/blocks/BlockRegistry.ts";
import type { BlockShapeRegistry } from "../../document/blocks/shape/BlockShapeRegistry.ts";
import type { VoxelChunk } from "../../document/world/storage/VoxelChunk.ts";
import {
  FACES,
  FACE_AXIS,
  FACE_OFFSETS,
  FACE_OPPOSITE,
  FACE_POSITIVE,
  type FACE,
  type Vec3
} from "../../document/geometry/faceDirection.ts";

// CONSTANTS
const kClaimed = 0x80;

export interface VoxelCollisionSurfaceOptions {
  blockRegistry: BlockRegistry;
  shapeRegistry: BlockShapeRegistry;
  scale: Vector3Like;
}

interface ClaimedCell {
  origin: Vec3;
  piece: CollisionPiece;
}

export class VoxelCollisionSurface {
  #pieces: CollisionPieces;
  #scale: Vec3;
  #grid = new Uint8Array(0);

  constructor(
    options: VoxelCollisionSurfaceOptions
  ) {
    const { blockRegistry, shapeRegistry, scale } = options;

    this.#pieces = new CollisionPieces({
      blocks: blockRegistry,
      shapes: shapeRegistry
    });
    this.#scale = [scale.x, scale.y, scale.z];
  }

  extract(
    collision: VoxelChunkCollision
  ): ColliderDesc | null {
    const { chunks } = collision;
    if (chunks.length === 0) {
      return null;
    }

    const { size } = chunks[0];
    this.#reset(size);
    const cells: ClaimedCell[] = [];
    for (const chunk of chunks) {
      this.#claimCells(chunk, cells);
    }
    if (cells.length === 0) {
      return null;
    }
    for (const side of FACES) {
      this.#fillShell(collision.neighbours[side], side, size);
    }

    const mesh = new WeldedMesh(size);
    for (const { origin, piece } of cells) {
      const cell = gridIndex(size, origin);
      for (const { vertices, cull } of piece.faces) {
        if (cull === null || !this.#isHidden(size, cell, cull)) {
          mesh.addPolygon(origin, vertices);
        }
      }
    }

    return mesh.empty ?
      null :
      { shape: mesh.toTrimesh(this.#scale) };
  }

  clear(): void {
    this.#pieces.clear();
    this.#grid = new Uint8Array(0);
  }

  #reset(
    size: number
  ): void {
    const volume = (size + 2) ** 3;
    if (this.#grid.length < volume) {
      this.#grid = new Uint8Array(volume);
    }
    else {
      this.#grid.fill(0, 0, volume);
    }
  }

  #claimCells(
    chunk: VoxelChunk,
    cells: ClaimedCell[]
  ): void {
    const { keys, values, capacity } = chunk.store;
    const { shift, mask, size } = chunk;

    for (let slot = 0; slot < capacity; slot++) {
      const linearIdx = keys[slot];
      if (linearIdx < 0) {
        continue;
      }

      const origin: Vec3 = [
        linearIdx & mask,
        (linearIdx >> shift) & mask,
        linearIdx >> (shift * 2)
      ];
      const index = gridIndex(size, origin);
      if (this.#grid[index] !== 0) {
        continue;
      }

      const piece = this.#pieces.resolveCell(chunk, origin, values[slot]);
      if (piece !== null) {
        this.#grid[index] = kClaimed | piece.occlusion;
        cells.push({ origin, piece });
      }
    }
  }

  #fillShell(
    chunks: readonly VoxelChunk[],
    side: FACE,
    size: number
  ): void {
    if (chunks.length === 0) {
      return;
    }

    const axis = FACE_AXIS[side];
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const local: Vec3 = [0, 0, 0];
    const shell: Vec3 = [0, 0, 0];
    local[axis] = FACE_POSITIVE[side] ? 0 : size - 1;
    shell[axis] = FACE_POSITIVE[side] ? size : -1;

    for (let a = 0; a < size; a++) {
      for (let b = 0; b < size; b++) {
        local[u] = a;
        local[v] = b;
        shell[u] = a;
        shell[v] = b;
        this.#grid[gridIndex(size, shell)] = this.#occlusionAt(chunks, local);
      }
    }
  }

  #occlusionAt(
    chunks: readonly VoxelChunk[],
    local: Readonly<Vec3>
  ): number {
    for (const chunk of chunks) {
      const piece = this.#pieces.resolveCell(
        chunk,
        local,
        chunk.storedAt(local[0], local[1], local[2])
      );
      if (piece !== null) {
        return piece.occlusion;
      }
    }

    return 0;
  }

  #isHidden(
    size: number,
    cell: number,
    side: FACE
  ): boolean {
    const [dx, dy, dz] = FACE_OFFSETS[side];
    const span = size + 2;
    const neighbour = this.#grid[cell + dx + (span * (dy + (span * dz)))];

    return (neighbour & (1 << FACE_OPPOSITE[side])) !== 0;
  }
}

function gridIndex(
  size: number,
  [x, y, z]: Readonly<Vec3>
): number {
  const span = size + 2;

  return (x + 1) + (span * ((y + 1) + (span * (z + 1))));
}
