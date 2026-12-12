// Import Third-party Dependencies
import { vec3 } from "@jolly-pixel/math";
import {
  ALL_COLLISION_GROUPS,
  COLLIDER_DEFAULTS,
  IDENTITY_ROTATION,
  collisionMask,
  type BoxShape,
  type ColliderDesc,
  type CollisionGroups,
  type QuaternionLike,
  type QueryShape,
  type Vector3Like
} from "@jolly-pixel/physics";
import type {
  Box3DModule,
  b3BodyId,
  b3Filter,
  b3MeshData,
  b3QueryFilter,
  b3ShapeDef,
  b3ShapeId,
  b3Vec3
} from "box3d.js/inline";

// Import Internal Dependencies
import {
  toQuat,
  toVec3
} from "./vectors.ts";

// CONSTANTS
const kAllCategories = 0xFFFF_FFFF_FFFF_FFFFn;
const kOrigin: Vector3Like = {
  x: 0,
  y: 0,
  z: 0
};
const kCorners = [-1, 1].flatMap(
  (x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z] as const))
);

export interface CreatedShape {
  id: b3ShapeId;
  mesh: b3MeshData | null;
}

export interface ShapeProxy {
  points: number[];
  radius: number;
}

export function createShape(
  module: Box3DModule,
  body: b3BodyId,
  desc: ColliderDesc
): CreatedShape {
  const {
    shape,
    offset = kOrigin,
    rotation = IDENTITY_ROTATION
  } = desc;
  const definition = shapeDefinition(module, desc);

  switch (shape.type) {
    case "box": {
      const hull = module.b3CreateHull(boxCorners(shape, offset, rotation));
      if (hull === null) {
        throw new RangeError("The box collider has no volume.");
      }
      const id = module.b3CreateHullShape(body, definition, hull);
      module.b3DestroyHull(hull);

      return {
        id,
        mesh: null
      };
    }
    case "sphere":
      return {
        id: module.b3CreateSphereShape(body, definition, {
          center: toVec3(offset),
          radius: shape.radius
        }),
        mesh: null
      };
    case "capsule": {
      const [center1, center2] = capsuleCenters(shape.halfHeight, offset, rotation);

      return {
        id: module.b3CreateCapsuleShape(body, definition, {
          center1,
          center2,
          radius: shape.radius
        }),
        mesh: null
      };
    }
    case "trimesh": {
      const mesh = module.b3CreateMesh(
        placedVertices(shape.vertices, offset, rotation),
        shape.indices
      );
      if (mesh === null) {
        throw new RangeError("The trimesh collider has no triangle.");
      }

      return {
        id: module.b3CreateMeshShape(body, definition, mesh, [1, 1, 1]),
        mesh
      };
    }
    default:
      return shape satisfies never;
  }
}

export function queryProxy(
  shape: QueryShape,
  rotation: QuaternionLike
): ShapeProxy {
  switch (shape.type) {
    case "box":
      return {
        points: boxCorners(shape, kOrigin, rotation),
        radius: 0
      };
    case "sphere":
      return {
        points: [0, 0, 0],
        radius: shape.radius
      };
    case "capsule":
      return {
        points: capsuleCenters(shape.halfHeight, kOrigin, rotation).flat(),
        radius: shape.radius
      };
    default:
      return shape satisfies never;
  }
}

export function queryFilter(
  filter: number = ALL_COLLISION_GROUPS
): b3QueryFilter {
  return {
    categoryBits: kAllCategories,
    maskBits: BigInt(collisionMask(filter)),
    id: 0n
  };
}

function shapeDefinition(
  module: Box3DModule,
  desc: ColliderDesc
): b3ShapeDef {
  const {
    friction = COLLIDER_DEFAULTS.friction,
    restitution = COLLIDER_DEFAULTS.restitution,
    density = COLLIDER_DEFAULTS.density,
    sensor = COLLIDER_DEFAULTS.sensor,
    groups = COLLIDER_DEFAULTS.groups
  } = desc;

  const definition = module.b3DefaultShapeDef();
  definition.baseMaterial.friction = friction;
  definition.baseMaterial.restitution = restitution;
  definition.density = density;
  definition.isSensor = sensor;
  definition.enableSensorEvents = true;
  definition.enableContactEvents = true;
  definition.filter = shapeFilter(groups);

  return definition;
}

function shapeFilter(
  groups: CollisionGroups
): b3Filter {
  return {
    categoryBits: BigInt(collisionMask(groups.memberships)),
    maskBits: BigInt(collisionMask(groups.filter)),
    groupIndex: 0
  };
}

function boxCorners(
  shape: BoxShape,
  offset: Vector3Like,
  rotation: QuaternionLike
): number[] {
  const { x, y, z } = shape.halfExtents;

  return kCorners.flatMap(
    ([sx, sy, sz]) => placed([sx * x, sy * y, sz * z], offset, rotation)
  );
}

function capsuleCenters(
  halfHeight: number,
  offset: Vector3Like,
  rotation: QuaternionLike
): [b3Vec3, b3Vec3] {
  return [
    placed([0, -halfHeight, 0], offset, rotation),
    placed([0, halfHeight, 0], offset, rotation)
  ];
}

function placedVertices(
  vertices: Float32Array,
  offset: Vector3Like,
  rotation: QuaternionLike
): Float32Array {
  const result = new Float32Array(vertices.length);
  for (let index = 0; index + 2 < vertices.length; index += 3) {
    result.set(
      placed(
        [vertices[index], vertices[index + 1], vertices[index + 2]],
        offset,
        rotation
      ),
      index
    );
  }

  return result;
}

function placed(
  point: b3Vec3,
  offset: Vector3Like,
  rotation: QuaternionLike
): b3Vec3 {
  const rotated = vec3.transformQuat(vec3.create(), point, toQuat(rotation));

  return vec3.add(rotated, rotated, toVec3(offset));
}
