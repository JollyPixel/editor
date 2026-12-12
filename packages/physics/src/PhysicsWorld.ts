// Import Third-party Dependencies
import type {
  QuaternionLike,
  Vector3Like
} from "@jolly-pixel/math";

// Import Internal Dependencies
import type { QueryShape } from "./ColliderShape.ts";
import type {
  BodyDesc,
  PhysicsBody
} from "./PhysicsBody.ts";
import type { PhysicsCollider } from "./PhysicsCollider.ts";

export interface ContactTouch {
  point: Vector3Like;
  normal: Vector3Like;
}

export interface ContactEvent {
  started: boolean;
  first: PhysicsCollider;
  second: PhysicsCollider;
  touch: ContactTouch | null;
}

export type ContactListener = (event: ContactEvent) => void;

export function reversedTouch(
  touch: ContactTouch
): ContactTouch {
  const { x, y, z } = touch.normal;

  return {
    point: { ...touch.point },
    normal: {
      x: 0 - x,
      y: 0 - y,
      z: 0 - z
    }
  };
}

export interface QueryFilter {
  exclude?: PhysicsBody;
  /**
   * @default ALL_COLLISION_GROUPS
   */
  filter?: number;
}

export interface Ray extends QueryFilter {
  origin: Vector3Like;
  direction: Vector3Like;
  maxDistance: number;
}

export interface ShapeOverlap extends QueryFilter {
  shape: QueryShape;
  position: Vector3Like;
  /**
   * @default { x: 0, y: 0, z: 0, w: 1 }
   */
  rotation?: QuaternionLike;
}

export interface ShapeCast extends ShapeOverlap {
  direction: Vector3Like;
  maxDistance: number;
}

export interface CastHit {
  collider: PhysicsCollider;
  distance: number;
  point: Vector3Like;
  normal: Vector3Like;
}

export interface PhysicsWorldOptions {
  /**
   * @default { x: 0, y: -9.81, z: 0 }
   */
  gravity?: Vector3Like;
}

export const DEFAULT_GRAVITY: Readonly<Vector3Like> = Object.freeze({
  x: 0,
  y: -9.81,
  z: 0
});

export const IDENTITY_ROTATION: Readonly<QuaternionLike> = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  w: 1
});

export interface PhysicsWorld {
  gravity: Vector3Like;

  createBody(
    desc: BodyDesc
  ): PhysicsBody;
  step(
    seconds: number
  ): void;
  drainContacts(
    listener: ContactListener
  ): void;
  castRay(
    ray: Ray
  ): CastHit | null;
  castShape(
    cast: ShapeCast
  ): CastHit | null;
  overlapShape(
    overlap: ShapeOverlap
  ): PhysicsCollider[];
  dispose(): void;
}

export interface PhysicsBackend {
  readonly name: string;

  createWorld(
    options?: PhysicsWorldOptions
  ): PhysicsWorld;
}
