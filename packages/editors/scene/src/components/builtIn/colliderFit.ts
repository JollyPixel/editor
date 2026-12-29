// Import Third-party Dependencies
import type * as THREE from "three";
import type { ContentBounds } from "@jolly-pixel/asset.scene/contract";
import type {
  SceneColliderSettings,
  SceneColliderShape
} from "@jolly-pixel/physics/ecs";
import type { Axis } from "@jolly-pixel/three";

// CONSTANTS
const kPrecision = 1e4;

export function colliderBounds(
  collider: Readonly<SceneColliderSettings>
): ContentBounds {
  const half = halfSize(collider.shape);
  const { offset } = collider;

  return {
    min: {
      x: offset.x - half.x,
      y: offset.y - half.y,
      z: offset.z - half.z
    },
    max: {
      x: offset.x + half.x,
      y: offset.y + half.y,
      z: offset.z + half.z
    }
  };
}

export function fitCollider(
  collider: Readonly<SceneColliderSettings>,
  bounds: Readonly<ContentBounds>,
  axis: Axis | null = null
): Readonly<SceneColliderSettings> {
  const { min, max } = bounds;
  const size = {
    x: max.x - min.x,
    y: max.y - min.y,
    z: max.z - min.z
  };

  return {
    ...moveCollider(collider, bounds),
    shape: fitShape(collider.shape, size, axis)
  };
}

export function moveCollider(
  collider: Readonly<SceneColliderSettings>,
  bounds: Readonly<ContentBounds>
): Readonly<SceneColliderSettings> {
  const { min, max } = bounds;

  return {
    ...collider,
    offset: {
      x: round((min.x + max.x) / 2),
      y: round((min.y + max.y) / 2),
      z: round((min.z + max.z) / 2)
    }
  };
}

function fitShape(
  shape: SceneColliderShape,
  size: THREE.Vector3Like,
  axis: Axis | null
): SceneColliderShape {
  switch (shape.type) {
    case "box":
      return {
        type: "box",
        halfExtents: {
          x: round(size.x / 2),
          y: round(size.y / 2),
          z: round(size.z / 2)
        }
      };
    case "sphere": {
      const diameter = axis === null ?
        Math.max(size.x, size.y, size.z) :
        size[axis];

      return {
        type: "sphere",
        radius: round(diameter / 2)
      };
    }
    case "capsule": {
      const radius = capsuleRadius(shape.radius, size, axis);
      const halfHeight = axis === null || axis === "y" ?
        Math.max(0, (size.y / 2) - radius) :
        shape.halfHeight;

      return {
        type: "capsule",
        halfHeight: round(halfHeight),
        radius: round(radius)
      };
    }
    default:
      return shape satisfies never;
  }
}

function capsuleRadius(
  radius: number,
  size: THREE.Vector3Like,
  axis: Axis | null
): number {
  switch (axis) {
    case null:
      return Math.max(size.x, size.z) / 2;
    case "y":
      return radius;
    default:
      return size[axis] / 2;
  }
}

function halfSize(
  shape: SceneColliderShape
): THREE.Vector3Like {
  switch (shape.type) {
    case "box":
      return shape.halfExtents;
    case "sphere":
      return {
        x: shape.radius,
        y: shape.radius,
        z: shape.radius
      };
    case "capsule":
      return {
        x: shape.radius,
        y: shape.halfHeight + shape.radius,
        z: shape.radius
      };
    default:
      return shape satisfies never;
  }
}

function round(
  value: number
): number {
  return Math.round(value * kPrecision) / kPrecision;
}
