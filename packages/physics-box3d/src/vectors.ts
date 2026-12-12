// Import Third-party Dependencies
import type {
  QuaternionLike,
  Vector3Like
} from "@jolly-pixel/physics";
import type {
  b3Quat,
  b3Vec3
} from "box3d.js/inline";

export function toVec3(
  vector: Vector3Like
): b3Vec3 {
  return [vector.x, vector.y, vector.z];
}

export function toQuat(
  quaternion: QuaternionLike
): b3Quat {
  return [quaternion.x, quaternion.y, quaternion.z, quaternion.w];
}

export function fromVec3(
  vector: Readonly<b3Vec3>
): Vector3Like {
  return {
    x: vector[0],
    y: vector[1],
    z: vector[2]
  };
}

export function fromQuat(
  quaternion: Readonly<b3Quat>
): QuaternionLike {
  return {
    x: quaternion[0],
    y: quaternion[1],
    z: quaternion[2],
    w: quaternion[3]
  };
}
