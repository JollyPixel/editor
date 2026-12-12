// Import Third-party Dependencies
import RAPIER from "@dimforge/rapier3d-compat";
import type { QueryShape } from "@jolly-pixel/physics";

export function rapierShape(
  shape: QueryShape
): RAPIER.Shape {
  switch (shape.type) {
    case "box":
      return new RAPIER.Cuboid(
        shape.halfExtents.x,
        shape.halfExtents.y,
        shape.halfExtents.z
      );
    case "sphere":
      return new RAPIER.Ball(shape.radius);
    case "capsule":
      return new RAPIER.Capsule(shape.halfHeight, shape.radius);
    default:
      return shape satisfies never;
  }
}
