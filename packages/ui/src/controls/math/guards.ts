// Import Internal Dependencies
import type {
  QuatLike,
  TransformLike,
  Vec2Like,
  Vec3Like,
  Vec4Like,
  Vector2Pair
} from "./types.ts";

// CONSTANTS
const kPairs: readonly Vector2Pair[] = ["xy", "xz", "yz"];
const kPairAxes: readonly string[] = ["x", "y", "z"];
const kVec2Axes: readonly string[] = ["x", "y"];
const kVec3Axes: readonly string[] = ["x", "y", "z"];
const kVec4Axes: readonly string[] = ["x", "y", "z", "w"];

export function isVec2Like(
  value: unknown
): value is Vec2Like {
  return hasAxes(value, kVec2Axes);
}

export function isVec3Like(
  value: unknown
): value is Vec3Like {
  return hasAxes(value, kVec3Axes);
}

export function isVec4Like(
  value: unknown
): value is Vec4Like {
  return hasAxes(value, kVec4Axes);
}

export function isQuatLike(
  value: unknown
): value is QuatLike {
  return hasAxes(value, kVec4Axes);
}

export function parseVec2Pair(
  value: unknown
): Vector2Pair | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  if (typeof Reflect.get(value, "w") === "number") {
    return null;
  }

  const axes = kPairAxes
    .filter((axis) => typeof Reflect.get(value, axis) === "number")
    .join("");

  return kPairs.find((pair) => pair === axes) ?? null;
}

export function isTransformLike(
  value: unknown
): value is TransformLike {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return isVec3Like(Reflect.get(value, "position")) &&
    isQuatLike(Reflect.get(value, "rotation")) &&
    isVec3Like(Reflect.get(value, "scale"));
}

function hasAxes(
  value: unknown,
  axes: readonly string[]
): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return axes.every((axis) => typeof Reflect.get(value, axis) === "number");
}
