// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import { FrameScheduler } from "@jolly-pixel/loop";

// Import Internal Dependencies
import { PhysicsSystem } from "#src/ecs/PhysicsSystem.ts";
import {
  DEFAULT_GRAVITY,
  IDENTITY_ROTATION,
  type BodyDesc,
  type ColliderDesc,
  type ContactEvent,
  type ContactListener,
  type PhysicsBackend,
  type PhysicsBody,
  type PhysicsCollider,
  type PhysicsWorld,
  type PhysicsWorldOptions,
  type QuaternionLike,
  type Vector3Like
} from "#src/index.ts";

export interface FakeCollider extends PhysicsCollider {
  readonly desc: ColliderDesc;
}

export type PhysicsCall =
  | ["step", seconds: number]
  | ["moveTo", position: Vector3Like, rotation?: QuaternionLike];

export class FakeBody implements PhysicsBody {
  readonly desc: BodyDesc;
  linearVelocity: Vector3Like = { x: 0, y: 0, z: 0 };
  angularVelocity: Vector3Like = { x: 0, y: 0, z: 0 };
  removed = false;

  #position: Vector3Like;
  #rotation: QuaternionLike;
  #calls: PhysicsCall[];

  constructor(
    desc: BodyDesc,
    calls: PhysicsCall[]
  ) {
    this.desc = structuredClone(desc);
    this.#position = { ...desc.position ?? { x: 0, y: 0, z: 0 } };
    this.#rotation = { ...desc.rotation ?? IDENTITY_ROTATION };
    this.#calls = calls;
  }

  get kind() {
    return this.desc.kind;
  }

  get position(): Vector3Like {
    this.#alive();

    return { ...this.#position };
  }

  get rotation(): QuaternionLike {
    this.#alive();

    return { ...this.#rotation };
  }

  teleport(
    position: Vector3Like,
    rotation: QuaternionLike = this.rotation
  ): void {
    this.#alive();
    this.#position = { ...position };
    this.#rotation = { ...rotation };
  }

  moveTo(
    ...target: Parameters<PhysicsBody["moveTo"]>
  ): void {
    this.#alive();
    this.#calls.push(["moveTo", ...structuredClone(target)]);
  }

  applyImpulse(): void {
    this.#alive();
  }

  applyForce(): void {
    this.#alive();
  }

  attach(
    desc: ColliderDesc
  ): FakeCollider {
    this.#alive();

    return {
      body: this,
      desc,
      sensor: desc.sensor ?? false,
      detach: () => undefined
    };
  }

  remove(): void {
    this.removed = true;
  }

  #alive(): void {
    if (this.removed) {
      throw new Error("The physics body was removed.");
    }
  }
}

export class FakePhysicsWorld implements PhysicsWorld {
  gravity: Vector3Like;
  readonly bodies: FakeBody[] = [];
  readonly calls: PhysicsCall[] = [];
  pendingContacts: ContactEvent[] = [];
  castRay: PhysicsWorld["castRay"] = () => null;
  castShape: PhysicsWorld["castShape"] = () => null;
  overlapShape: PhysicsWorld["overlapShape"] = () => [];
  disposed = false;

  constructor(
    options: PhysicsWorldOptions = {}
  ) {
    this.gravity = options.gravity ?? DEFAULT_GRAVITY;
  }

  createBody(
    desc: BodyDesc
  ): FakeBody {
    this.#alive();
    const body = new FakeBody(desc, this.calls);
    this.bodies.push(body);

    return body;
  }

  step(
    seconds: number
  ): void {
    this.#alive();
    this.calls.push(["step", seconds]);
  }

  drainContacts(
    listener: ContactListener
  ): void {
    this.pendingContacts.splice(0).forEach(listener);
  }

  dispose(): void {
    this.disposed = true;
  }

  #alive(): void {
    if (this.disposed) {
      throw new Error("The physics world was disposed.");
    }
  }
}

export const FAKE_BACKEND: PhysicsBackend = {
  name: "fake",
  createWorld: (options) => new FakePhysicsWorld(options)
};

export function createPhysicsHarness(
  options?: PhysicsWorldOptions
) {
  const world = new Systems.HeadlessWorld();
  world.connect().start();
  const system = PhysicsSystem.attach(world, FAKE_BACKEND, options);

  return {
    world,
    system,
    physics: system.physics as FakePhysicsWorld,
    tick(
      steps = 1,
      alpha = 0
    ): void {
      world.tick({
        ...new FrameScheduler().advance(0),
        render: true,
        steps,
        alpha
      });
    }
  };
}
