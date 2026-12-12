// Import Internal Dependencies
import type { BlockRegistry } from "../../document/blocks/BlockRegistry.ts";
import { BlockComplements } from "../../document/blocks/BlockComplements.ts";
import {
  isBoundaryFace,
  type FacePlacement
} from "../../document/blocks/face/index.ts";
import type { BlockShape } from "../../document/blocks/shape/BlockShape.ts";
import type { BlockShapeRegistry } from "../../document/blocks/shape/BlockShapeRegistry.ts";
import { computeOcclusionMask } from "../../document/blocks/shape/shapeOcclusion.ts";
import {
  FACES,
  FACE_AXIS,
  FACE_POSITIVE,
  type FACE,
  type Vec3
} from "../../document/geometry/faceDirection.ts";
import {
  mirrorsWinding,
  rotateVertex,
  transformFace
} from "../../document/geometry/rotation.ts";
import { VoxelTransform } from "../../document/geometry/VoxelTransform.ts";
import type { VoxelChunk } from "../../document/world/storage/VoxelChunk.ts";
import {
  isMergedVoxel,
  unmarkMerged
} from "../../document/world/storage/mergedVoxel.ts";
import {
  VOXEL_ABSENT,
  voxelBlockId,
  voxelTransform,
  type PackedVoxel
} from "../../document/world/storage/packedVoxel.ts";

// CONSTANTS
const kFullCell = boxPiece([0, 0, 0], [1, 1, 1]);

export interface CollisionFace extends FacePlacement {
  cull: FACE | null;
}

export interface CollisionPiece {
  faces: readonly CollisionFace[];
  occlusion: number;
}

export interface CollisionPiecesOptions {
  blocks: BlockRegistry;
  shapes: BlockShapeRegistry;
}

export class CollisionPieces {
  #blocks: BlockRegistry;
  #shapes: BlockShapeRegistry;
  #complements: BlockComplements;
  #blocksVersion = -1;
  #shapesVersion = -1;
  #pieces = new Map<PackedVoxel, CollisionPiece | null>();

  constructor(
    options: CollisionPiecesOptions
  ) {
    this.#blocks = options.blocks;
    this.#shapes = options.shapes;
    this.#complements = new BlockComplements(options);
  }

  resolveCell(
    chunk: VoxelChunk,
    [lx, ly, lz]: Readonly<Vec3>,
    packed: PackedVoxel
  ): CollisionPiece | null {
    if (!isMergedVoxel(packed)) {
      return this.#resolve(packed);
    }

    const primary = unmarkMerged(packed);
    const partner = chunk.partnerAt(lx, ly, lz);
    const first = this.#resolve(primary);
    const second = this.#resolve(partner);
    if (first === null) {
      return second;
    }
    if (second === null) {
      return first;
    }
    if (this.#complements.complements(primary, partner)) {
      return kFullCell;
    }

    return {
      faces: [...first.faces, ...second.faces],
      occlusion: first.occlusion | second.occlusion
    };
  }

  clear(): void {
    this.#pieces.clear();
  }

  #resolve(
    packed: PackedVoxel
  ): CollisionPiece | null {
    if (packed === VOXEL_ABSENT) {
      return null;
    }
    if (
      this.#blocksVersion !== this.#blocks.version ||
      this.#shapesVersion !== this.#shapes.version
    ) {
      this.#pieces.clear();
      this.#blocksVersion = this.#blocks.version;
      this.#shapesVersion = this.#shapes.version;
    }

    let piece = this.#pieces.get(packed);
    if (piece === undefined) {
      piece = this.#build(packed);
      this.#pieces.set(packed, piece);
    }

    return piece;
  }

  #build(
    packed: PackedVoxel
  ): CollisionPiece | null {
    const block = this.#blocks.get(voxelBlockId(packed));
    if (!block?.collidable) {
      return null;
    }

    const shape = this.#shapes.get(block.shapeId);
    if (!shape || shape.collisionHint === "none") {
      return null;
    }

    const transform = VoxelTransform.fromPacked(voxelTransform(packed));

    return shape.collisionHint === "trimesh" ?
      shapePiece(shape, transform) :
      boundsPiece(shape, transform);
  }
}

function shapePiece(
  shape: BlockShape,
  transform: VoxelTransform
): CollisionPiece {
  const mirrored = mirrorsWinding(transform);
  const faces = shape.faces.map((face) => {
    const vertices = face.vertices.map((vertex) => rotateVertex(vertex, transform));
    if (mirrored) {
      vertices.reverse();
    }

    return {
      face: transformFace(face.face, transform),
      vertices,
      cull: face.cull === null ? null : transformFace(face.cull, transform)
    };
  });

  return {
    faces,
    occlusion: computeOcclusionMask(faces)
  };
}

function boundsPiece(
  shape: BlockShape,
  transform: VoxelTransform
): CollisionPiece | null {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const face of shape.faces) {
    for (const vertex of face.vertices) {
      const point = rotateVertex(vertex, transform);
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], point[axis]);
        max[axis] = Math.max(max[axis], point[axis]);
      }
    }
  }

  if (min.some((value, axis) => max[axis] - value <= 0)) {
    return null;
  }

  return boxPiece(min, max);
}

function boxPiece(
  min: Readonly<Vec3>,
  max: Readonly<Vec3>
): CollisionPiece {
  const faces = FACES.map((side) => {
    const placement = {
      face: side,
      vertices: boxSide(min, max, side)
    };

    return {
      ...placement,
      cull: isBoundaryFace(placement) ? side : null
    };
  });

  return {
    faces,
    occlusion: computeOcclusionMask(faces)
  };
}

function boxSide(
  min: Readonly<Vec3>,
  max: Readonly<Vec3>,
  side: FACE
): Vec3[] {
  const axis = FACE_AXIS[side];
  const u = (axis + 1) % 3;
  const v = (axis + 2) % 3;
  const plane = FACE_POSITIVE[side] ? max[axis] : min[axis];
  const corners = [
    [min[u], min[v]],
    [max[u], min[v]],
    [max[u], max[v]],
    [min[u], max[v]]
  ];

  const vertices = corners.map(([cornerU, cornerV]) => {
    const vertex: Vec3 = [0, 0, 0];
    vertex[axis] = plane;
    vertex[u] = cornerU;
    vertex[v] = cornerV;

    return vertex;
  });

  return FACE_POSITIVE[side] ? vertices : vertices.reverse();
}
