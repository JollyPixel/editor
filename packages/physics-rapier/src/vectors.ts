// Import Third-party Dependencies
import type {
  QuaternionLike,
  Vector3Like
} from "@jolly-pixel/physics";

export function copyVector(
  vector: Vector3Like
): Vector3Like {
  return {
    x: vector.x,
    y: vector.y,
    z: vector.z
  };
}

export function copyQuaternion(
  quaternion: QuaternionLike
): QuaternionLike {
  return {
    x: quaternion.x,
    y: quaternion.y,
    z: quaternion.z,
    w: quaternion.w
  };
}

export function unitVector(
  vector: Vector3Like
): Vector3Like | null {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  if (length === 0) {
    return null;
  }

  return {
    x: vector.x / length,
    y: vector.y / length,
    z: vector.z / length
  };
}
