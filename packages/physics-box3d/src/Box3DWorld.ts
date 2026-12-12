// Import Third-party Dependencies
import { vec3 } from "@jolly-pixel/math";
import {
  IDENTITY_ROTATION,
  type BodyDesc,
  type CastHit,
  type ContactListener,
  type PhysicsBody,
  type PhysicsCollider,
  type PhysicsWorld,
  type Ray,
  type ShapeCast,
  type ShapeOverlap,
  type Vector3Like
} from "@jolly-pixel/physics";
import type {
  Box3DModule,
  b3ShapeId,
  b3Vec3,
  b3WorldId
} from "box3d.js/inline";

// Import Internal Dependencies
import { Box3DBody } from "./Box3DBody.ts";
import type { Box3DCollider } from "./Box3DCollider.ts";
import { Box3DContacts } from "./Box3DContacts.ts";
import { Box3DScene } from "./Box3DScene.ts";
import {
  queryFilter,
  queryProxy
} from "./shapes.ts";
import {
  fromVec3,
  toVec3
} from "./vectors.ts";

// CONSTANTS
const kSubSteps = 4;
const kIgnore = -1;

type SweepVisitor = (
  id: b3ShapeId,
  point: b3Vec3,
  normal: b3Vec3,
  fraction: number
) => number;

interface SweepHit {
  collider: Box3DCollider;
  fraction: number;
  point: b3Vec3;
  normal: b3Vec3;
}

export class Box3DWorld implements PhysicsWorld {
  readonly module: Box3DModule;
  readonly native: b3WorldId;

  #scene: Box3DScene;
  #contacts: Box3DContacts;
  #drainable = false;
  #disposed = false;

  constructor(
    module: Box3DModule,
    native: b3WorldId
  ) {
    this.module = module;
    this.native = native;
    this.#scene = new Box3DScene(module, native);
    this.#contacts = new Box3DContacts(this.#scene);
  }

  get gravity(): Vector3Like {
    return fromVec3(this.module.b3World_GetGravity([0, 0, 0], this.native));
  }

  set gravity(
    value: Vector3Like
  ) {
    this.module.b3World_SetGravity(this.native, toVec3(value));
  }

  createBody(
    desc: BodyDesc
  ): Box3DBody {
    this.#assertAlive();

    return new Box3DBody(this.#scene, desc);
  }

  step(
    seconds: number
  ): void {
    this.#assertAlive();
    const moved = this.#scene.applyTargets(seconds);
    this.module.b3World_Step(this.native, seconds, kSubSteps);
    for (const body of moved) {
      this.module.b3Body_SetLinearVelocity(body.native, [0, 0, 0]);
      this.module.b3Body_SetAngularVelocity(body.native, [0, 0, 0]);
    }
    this.#drainable = true;
  }

  drainContacts(
    listener: ContactListener
  ): void {
    if (!this.#drainable || this.#disposed) {
      return;
    }
    this.#drainable = false;

    for (const event of this.#contacts.read()) {
      listener(event);
    }
  }

  castRay(
    ray: Ray
  ): CastHit | null {
    const {
      origin, direction, maxDistance, exclude, filter
    } = ray;
    const sweep = translation(direction, maxDistance);
    if (sweep === null) {
      return null;
    }

    return this.#nearest(exclude, maxDistance, (visit) => this.module.b3World_CastRay(
      this.native,
      toVec3(origin),
      sweep,
      queryFilter(filter),
      visit
    ));
  }

  castShape(
    cast: ShapeCast
  ): CastHit | null {
    const {
      shape, position, rotation = IDENTITY_ROTATION, direction, maxDistance, exclude, filter
    } = cast;
    const sweep = translation(direction, maxDistance);
    if (sweep === null) {
      return null;
    }

    const proxy = queryProxy(shape, rotation);

    return this.#nearest(exclude, maxDistance, (visit) => this.module.b3World_CastShape(
      this.native,
      toVec3(position),
      proxy.points,
      proxy.radius,
      sweep,
      queryFilter(filter),
      visit
    ));
  }

  overlapShape(
    overlap: ShapeOverlap
  ): PhysicsCollider[] {
    const {
      shape, position, rotation = IDENTITY_ROTATION, exclude, filter
    } = overlap;
    const proxy = queryProxy(shape, rotation);
    const colliders: PhysicsCollider[] = [];
    this.module.b3World_OverlapShape(
      this.native,
      toVec3(position),
      proxy.points,
      proxy.radius,
      queryFilter(filter),
      (id: b3ShapeId) => {
        const collider = this.#queried(id, exclude);
        if (collider !== undefined) {
          colliders.push(collider);
        }

        return true;
      }
    );

    return colliders;
  }

  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;

    this.module.b3DestroyWorld(this.native);
    this.#scene.clear();
    this.#contacts.dispose();
  }

  #nearest(
    exclude: PhysicsBody | undefined,
    maxDistance: number,
    sweep: (visit: SweepVisitor) => void
  ): CastHit | null {
    let best: SweepHit | null = null;
    sweep((id, point, normal, fraction) => {
      const collider = this.#queried(id, exclude);
      if (collider === undefined) {
        return kIgnore;
      }
      if (best === null || fraction < best.fraction) {
        best = { collider, fraction, point, normal };
      }

      return fraction;
    });

    return castHit(best, maxDistance);
  }

  #queried(
    id: b3ShapeId,
    exclude: PhysicsBody | undefined
  ): Box3DCollider | undefined {
    const collider = this.#scene.collider(id);
    if (collider === undefined || collider.sensor || collider.body === exclude) {
      return undefined;
    }

    return collider;
  }

  #assertAlive(): void {
    if (this.#disposed) {
      throw new Error("The physics world was disposed.");
    }
  }
}

function translation(
  direction: Vector3Like,
  distance: number
): b3Vec3 | null {
  const unit = vec3.normalize(vec3.create(), toVec3(direction));
  if (vec3.squaredLength(unit) === 0) {
    return null;
  }

  return vec3.scale(unit, unit, distance);
}

function castHit(
  hit: SweepHit | null,
  maxDistance: number
): CastHit | null {
  if (hit === null) {
    return null;
  }

  return {
    collider: hit.collider,
    distance: hit.fraction * maxDistance,
    point: fromVec3(hit.point),
    normal: fromVec3(hit.normal)
  };
}
