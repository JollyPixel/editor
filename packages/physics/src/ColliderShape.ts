// Import Third-party Dependencies
import type {
  QuaternionLike,
  Vector3Like
} from "@jolly-pixel/math";

export interface BoxShape {
  type: "box";
  halfExtents: Vector3Like;
}

export interface SphereShape {
  type: "sphere";
  radius: number;
}

export interface CapsuleShape {
  type: "capsule";
  halfHeight: number;
  radius: number;
}

export interface TrimeshShape {
  type: "trimesh";
  vertices: Float32Array;
  indices: Uint32Array;
}

export type ColliderShape =
  | BoxShape
  | SphereShape
  | CapsuleShape
  | TrimeshShape;

export type QueryShape =
  | BoxShape
  | SphereShape
  | CapsuleShape;

export interface CollisionGroups {
  memberships: number;
  filter: number;
}

export const COLLISION_GROUP_COUNT = 16;
export const ALL_COLLISION_GROUPS = (1 << COLLISION_GROUP_COUNT) - 1;

export function collisionMask(
  mask: number
): number {
  return mask & ALL_COLLISION_GROUPS;
}

export interface ColliderDesc {
  shape: ColliderShape;
  /**
   * Position relative to the body.
   * @default { x: 0, y: 0, z: 0 }
   */
  offset?: Vector3Like;
  /**
   * Rotation relative to the body.
   * @default { x: 0, y: 0, z: 0, w: 1 }
   */
  rotation?: QuaternionLike;
  /**
   * @default 0.5
   */
  friction?: number;
  /**
   * @default 0
   */
  restitution?: number;
  /**
   * @default 1
   */
  density?: number;
  /**
   * Reports contacts without a collision response.
   * @default false
   */
  sensor?: boolean;
  /**
   * @default { memberships: ALL_COLLISION_GROUPS, filter: ALL_COLLISION_GROUPS }
   */
  groups?: CollisionGroups;
}

export const COLLIDER_DEFAULTS = {
  friction: 0.5,
  restitution: 0,
  density: 1,
  sensor: false,
  groups: Object.freeze({
    memberships: ALL_COLLISION_GROUPS,
    filter: ALL_COLLISION_GROUPS
  })
} as const;
