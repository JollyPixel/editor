// Import Third-party Dependencies
import RAPIER from "@dimforge/rapier3d-compat";
import {
  IDENTITY_ROTATION,
  reversedTouch,
  type BodyDesc,
  type CastHit,
  type ContactListener,
  type ContactTouch,
  type PhysicsBody,
  type PhysicsCollider,
  type PhysicsWorld,
  type Ray,
  type ShapeCast,
  type ShapeOverlap,
  type Vector3Like
} from "@jolly-pixel/physics";

// Import Internal Dependencies
import { RapierBody } from "./RapierBody.ts";
import type { RapierCollider } from "./RapierCollider.ts";
import { RapierScene } from "./RapierScene.ts";
import { queryGroups } from "./groups.ts";
import { rapierShape } from "./queryShapes.ts";
import {
  copyQuaternion,
  copyVector,
  unitVector
} from "./vectors.ts";

// CONSTANTS
const kQueryFlags = RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;

export class RapierWorld implements PhysicsWorld {
  readonly native: RAPIER.World;

  #scene: RapierScene;
  #events = new RAPIER.EventQueue(true);
  #disposed = false;

  constructor(
    native: RAPIER.World
  ) {
    this.native = native;
    this.#scene = new RapierScene(native);
  }

  get gravity(): Vector3Like {
    const { x, y, z } = this.native.gravity;

    return { x, y, z };
  }

  set gravity(
    value: Vector3Like
  ) {
    this.native.gravity = copyVector(value);
  }

  createBody(
    desc: BodyDesc
  ): RapierBody {
    this.#assertAlive();

    return new RapierBody(this.#scene, desc);
  }

  step(
    seconds: number
  ): void {
    this.#assertAlive();
    this.native.timestep = seconds;
    this.native.step(this.#events);
    this.#scene.resetForces();
  }

  drainContacts(
    listener: ContactListener
  ): void {
    this.#events.drainCollisionEvents((firstHandle, secondHandle, started) => {
      const first = this.#scene.collider(firstHandle);
      const second = this.#scene.collider(secondHandle);
      if (
        first === undefined ||
        second === undefined ||
        (first.sensor && second.sensor)
      ) {
        return;
      }

      const touches = started && !first.sensor && !second.sensor;
      listener({
        started,
        first,
        second,
        touch: touches ? this.#touch(first, second) : null
      });
    });
  }

  castRay(
    ray: Ray
  ): CastHit | null {
    const {
      origin, direction, maxDistance, exclude, filter
    } = ray;
    const unit = unitVector(direction);
    if (unit === null) {
      return null;
    }

    const hit = this.native.castRayAndGetNormal(
      new RAPIER.Ray(copyVector(origin), unit),
      maxDistance,
      true,
      kQueryFlags,
      queryGroups(filter),
      undefined,
      excludedBody(exclude)
    );
    if (hit === null) {
      return null;
    }
    const collider = this.#scene.collider(hit.collider.handle);
    if (collider === undefined) {
      return null;
    }

    const distance = hit.timeOfImpact;

    return {
      collider,
      distance,
      point: {
        x: origin.x + (unit.x * distance),
        y: origin.y + (unit.y * distance),
        z: origin.z + (unit.z * distance)
      },
      normal: copyVector(hit.normal)
    };
  }

  castShape(
    cast: ShapeCast
  ): CastHit | null {
    const {
      shape, position, rotation = IDENTITY_ROTATION, direction, maxDistance, exclude, filter
    } = cast;
    const unit = unitVector(direction);
    if (unit === null) {
      return null;
    }

    const hit = this.native.castShape(
      copyVector(position),
      copyQuaternion(rotation),
      unit,
      rapierShape(shape),
      0,
      maxDistance,
      true,
      kQueryFlags,
      queryGroups(filter),
      undefined,
      excludedBody(exclude)
    );
    if (hit === null) {
      return null;
    }
    const collider = this.#scene.collider(hit.collider.handle);
    if (collider === undefined) {
      return null;
    }

    return {
      collider,
      distance: hit.time_of_impact,
      point: copyVector(hit.witness1),
      normal: copyVector(hit.normal1)
    };
  }

  overlapShape(
    overlap: ShapeOverlap
  ): PhysicsCollider[] {
    const {
      shape, position, rotation = IDENTITY_ROTATION, exclude, filter
    } = overlap;
    const colliders: PhysicsCollider[] = [];
    this.native.intersectionsWithShape(
      copyVector(position),
      copyQuaternion(rotation),
      rapierShape(shape),
      (native) => {
        const collider = this.#scene.collider(native.handle);
        if (collider !== undefined) {
          colliders.push(collider);
        }

        return true;
      },
      kQueryFlags,
      queryGroups(filter),
      undefined,
      excludedBody(exclude)
    );

    return colliders;
  }

  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;

    this.#scene.clear();
    this.#events.free();
    this.native.free();
  }

  #touch(
    first: RapierCollider,
    second: RapierCollider
  ): ContactTouch | null {
    let touch: ContactTouch | null = null;
    this.native.contactPair(first.native, second.native, (manifold, flipped) => {
      const count = manifold.numSolverContacts();
      if (touch !== null || count === 0) {
        return;
      }

      const point = { x: 0, y: 0, z: 0 };
      for (let index = 0; index < count; index++) {
        const contact = manifold.solverContactPoint(index);
        if (contact !== null) {
          point.x += contact.x / count;
          point.y += contact.y / count;
          point.z += contact.z / count;
        }
      }
      const found = {
        point,
        normal: copyVector(manifold.normal())
      };
      touch = flipped ? reversedTouch(found) : found;
    });

    return touch;
  }

  #assertAlive(): void {
    if (this.#disposed) {
      throw new Error("The physics world was disposed.");
    }
  }
}

function excludedBody(
  body: PhysicsBody | undefined
): RAPIER.RigidBody | undefined {
  return body instanceof RapierBody ? body.native : undefined;
}
