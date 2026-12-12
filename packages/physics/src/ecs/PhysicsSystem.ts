// Import Third-party Dependencies
import type {
  Actor,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { PhysicsBody } from "../PhysicsBody.ts";
import type { PhysicsCollider } from "../PhysicsCollider.ts";
import {
  reversedTouch,
  type CastHit,
  type ContactEvent,
  type ContactTouch,
  type PhysicsBackend,
  type PhysicsWorld,
  type PhysicsWorldOptions,
  type Ray,
  type ShapeCast,
  type ShapeOverlap
} from "../PhysicsWorld.ts";

// CONSTANTS
const kSystems = new WeakMap<object, PhysicsSystem>();

export type EngineWorld = Systems.World<any, any>;

export interface PhysicsStepObserver {
  beforeStep?(): void;
  afterStep?(): void;
}

export interface ActorCastHit extends CastHit {
  actor: Actor<any> | null;
}

export interface ActorCollider {
  collider: PhysicsCollider;
  actor: Actor<any> | null;
}

export interface ActorContact {
  started: boolean;
  collider: PhysicsCollider;
  other: PhysicsCollider;
  actor: Actor<any> | null;
  touch: ContactTouch | null;
}

export type ActorContactListener = (contact: ActorContact) => void;

interface BodyOwner {
  actor: Actor<any>;
  onContact?: ActorContactListener;
}

export class PhysicsSystem {
  static attach(
    world: EngineWorld,
    backend: PhysicsBackend,
    options?: PhysicsWorldOptions
  ): PhysicsSystem {
    assertDetached(world);

    return new PhysicsSystem(world, backend.createWorld(options));
  }

  static require(
    world: EngineWorld
  ): PhysicsSystem {
    const system = kSystems.get(world);
    if (system === undefined) {
      throw new Error("No PhysicsSystem is attached to this world.");
    }

    return system;
  }

  readonly physics: PhysicsWorld;

  #world: EngineWorld;
  #observers = new Set<PhysicsStepObserver>();
  #owners = new WeakMap<PhysicsBody, BodyOwner>();

  constructor(
    world: EngineWorld,
    physics: PhysicsWorld
  ) {
    assertDetached(world);

    this.#world = world;
    this.physics = physics;
    kSystems.set(world, this);
    world.on("afterFixedUpdate", this.#step);
  }

  ownedBodies(
    actor: Actor<any>,
    onContact?: ActorContactListener
  ): Pick<PhysicsWorld, "createBody"> {
    const owner = {
      actor,
      onContact
    };

    return {
      createBody: (desc) => {
        const body = this.physics.createBody(desc);
        this.#owners.set(body, owner);

        return body;
      }
    };
  }

  observeSteps(
    observer: PhysicsStepObserver
  ): () => void {
    const entry = { ...observer };
    this.#observers.add(entry);

    return () => {
      this.#observers.delete(entry);
    };
  }

  castRay(
    ray: Ray
  ): ActorCastHit | null {
    return this.#withActor(this.physics.castRay(ray));
  }

  castShape(
    cast: ShapeCast
  ): ActorCastHit | null {
    return this.#withActor(this.physics.castShape(cast));
  }

  overlapShape(
    overlap: ShapeOverlap
  ): ActorCollider[] {
    return this.physics.overlapShape(overlap).map((collider) => {
      return {
        collider,
        actor: this.#actor(collider)
      };
    });
  }

  dispose(): void {
    this.#world.off("afterFixedUpdate", this.#step);
    kSystems.delete(this.#world);
    this.#observers.clear();
    this.physics.dispose();
  }

  #withActor(
    hit: CastHit | null
  ): ActorCastHit | null {
    return hit === null ? null : {
      ...hit,
      actor: this.#actor(hit.collider)
    };
  }

  #actor(
    collider: PhysicsCollider
  ): Actor<any> | null {
    return this.#owners.get(collider.body)?.actor ?? null;
  }

  #step = (
    seconds: number
  ): void => {
    for (const observer of this.#observers) {
      observer.beforeStep?.();
    }
    this.physics.step(seconds);
    for (const observer of this.#observers) {
      observer.afterStep?.();
    }
    this.physics.drainContacts(this.#dispatchContact);
  };

  #dispatchContact = (
    event: ContactEvent
  ): void => {
    const first = this.#owners.get(event.first.body);
    const second = this.#owners.get(event.second.body);

    const { started, touch } = event;

    first?.onContact?.({
      started,
      collider: event.first,
      other: event.second,
      actor: second?.actor ?? null,
      touch
    });
    second?.onContact?.({
      started,
      collider: event.second,
      other: event.first,
      actor: first?.actor ?? null,
      touch: touch === null ? null : reversedTouch(touch)
    });
  };
}

function assertDetached(
  world: EngineWorld
): void {
  if (kSystems.has(world)) {
    throw new Error("A PhysicsSystem is already attached to this world.");
  }
}
