// Import Third-party Dependencies
import type {
  BodyDesc,
  ColliderDesc,
  PhysicsBody
} from "@jolly-pixel/physics";
import * as THREE from "three";

// Import Internal Dependencies
import {
  PhysicsVoxelCollider,
  type PhysicsVoxelColliderOptions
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

export type Cell = [
  x: number,
  y: number,
  z: number,
  blockId?: number,
  transform?: number,
  partnerId?: number
];

export interface CollisionScene {
  layers: Cell[][];
  size?: number;
  origin?: THREE.Vector3Like;
  neighbours?: Partial<Record<FACE, Cell[]>>;
}

export interface RecordedBody {
  desc: BodyDesc;
  colliders: ColliderDesc[];
  removed: number;
}

export interface SurfaceMeasure {
  triangles: number;
  vertices: number;
  area: number;
  volume: number;
  min: number[];
  max: number[];
  welded: boolean;
}

function makeChunk(
  cells: Cell[],
  size = 4
): VoxelChunk {
  const chunk = new VoxelChunk([0, 0, 0], size);
  for (const [x, y, z, blockId = 1, transform = 0, partnerId] of cells) {
    const partner = partnerId === undefined ? undefined : { blockId: partnerId, transform: 0 };
    writeChunkVoxel(chunk, [x, y, z], { blockId, transform, partner });
  }

  return chunk;
}

export function makeCollider(
  blocks: BlockDefinition[],
  placement?: PhysicsVoxelColliderOptions["placement"]
) {
  const bodies: RecordedBody[] = [];
  const shapeRegistry = BlockShapeRegistry.createDefault();
  const collider = new PhysicsVoxelCollider({
    world: {
      createBody(desc) {
        const body: RecordedBody = { desc, colliders: [], removed: 0 };
        bodies.push(body);

        return {
          attach: (colliderDesc: ColliderDesc) => body.colliders.push(colliderDesc),
          remove: () => body.removed++
        } as unknown as PhysicsBody;
      }
    },
    blockRegistry: new BlockRegistry(blocks),
    shapeRegistry,
    placement
  });

  return {
    collider,
    bodies,
    shapeRegistry,
    rebuild(
      key: string,
      { layers, size, origin = { x: 0, y: 0, z: 0 }, neighbours = {} }: CollisionScene
    ): RecordedBody | undefined {
      const { length } = bodies;
      collider.rebuildChunk(key, {
        origin,
        chunks: layers.map((cells) => makeChunk(cells, size)),
        neighbours: FACES.map((face) => {
          const cells = neighbours[face];

          return cells === undefined ? [] : [makeChunk(cells, size)];
        }),
        geometries: new Map()
      });

      return bodies[length];
    }
  };
}

export function measureSurface(
  body: RecordedBody | undefined
): SurfaceMeasure {
  const [{ shape }, ...others] = body?.colliders ?? [];
  if (shape.type !== "trimesh" || others.length > 0) {
    throw new TypeError("The voxel collider should attach one trimesh.");
  }

  const { vertices, indices } = shape;
  const points = Array.from(
    { length: vertices.length / 3 },
    (_, index) => new THREE.Vector3().fromArray(vertices, index * 3)
  );
  let area = 0;
  let volume = 0;
  for (let index = 0; index < indices.length; index += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => points[indices[index + corner]]);
    volume += a.dot(b.clone().cross(c)) / 6;
    area += new THREE.Triangle(a, b, c).getArea();
  }
  const { min, max } = new THREE.Box3().setFromPoints(points);

  return {
    triangles: indices.length / 3,
    vertices: points.length,
    area: Math.round(area * 1e6) / 1e6,
    volume: Math.round(volume * 1e6) / 1e6,
    min: min.toArray(),
    max: max.toArray(),
    welded: new Set(points.map((point) => point.toArray().join())).size === points.length
  };
}
