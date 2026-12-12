// Import Third-party Dependencies
import {
  BODY_DEFAULTS,
  IDENTITY_ROTATION,
  type BodyDesc,
  type BodyKind,
  type ColliderDesc,
  type PhysicsBody,
  type QuaternionLike,
  type Vector3Like
} from "@jolly-pixel/physics";
import type {
  Box3DModule,
  b3BodyDef,
  b3BodyId,
  b3BodyType
} from "box3d.js/inline";

// Import Internal Dependencies
import { Box3DCollider } from "./Box3DCollider.ts";
import type { Box3DScene } from "./Box3DScene.ts";
import {
  fromQuat,
  fromVec3,
  toQuat,
  toVec3
} from "./vectors.ts";

export class Box3DBody implements PhysicsBody {
  readonly kind: BodyKind;
  readonly native: b3BodyId;

  #scene: Box3DScene;

  constructor(
    scene: Box3DScene,
    desc: BodyDesc
  ) {
    this.kind = desc.kind;
    this.#scene = scene;
    this.native = scene.module.b3CreateBody(
      scene.world,
      bodyDefinition(scene.module, desc)
    );
    scene.addBody(this);
  }

  get position(): Vector3Like {
    return fromVec3(
      this.#scene.module.b3Body_GetPosition([0, 0, 0], this.#alive())
    );
  }

  get rotation(): QuaternionLike {
    return fromQuat(
      this.#scene.module.b3Body_GetRotation([0, 0, 0, 1], this.#alive())
    );
  }

  get linearVelocity(): Vector3Like {
    return fromVec3(
      this.#scene.module.b3Body_GetLinearVelocity([0, 0, 0], this.#alive())
    );
  }

  set linearVelocity(
    value: Vector3Like
  ) {
    this.#scene.module.b3Body_SetLinearVelocity(this.#alive(), toVec3(value));
  }

  get angularVelocity(): Vector3Like {
    return fromVec3(
      this.#scene.module.b3Body_GetAngularVelocity([0, 0, 0], this.#alive())
    );
  }

  set angularVelocity(
    value: Vector3Like
  ) {
    this.#scene.module.b3Body_SetAngularVelocity(this.#alive(), toVec3(value));
  }

  teleport(
    position: Vector3Like,
    rotation: QuaternionLike = this.rotation
  ): void {
    const { module } = this.#scene;
    const body = this.#alive();
    module.b3Body_SetTransform(body, toVec3(position), toQuat(rotation));
    module.b3Body_SetAwake(body, true);
  }

  moveTo(
    position: Vector3Like,
    rotation: QuaternionLike = this.rotation
  ): void {
    this.#alive();
    this.#scene.queueTarget(this, {
      position: toVec3(position),
      quaternion: toQuat(rotation)
    });
  }

  applyImpulse(
    impulse: Vector3Like
  ): void {
    this.#scene.module.b3Body_ApplyLinearImpulseToCenter(
      this.#alive(),
      toVec3(impulse),
      true
    );
  }

  applyForce(
    force: Vector3Like
  ): void {
    this.#scene.module.b3Body_ApplyForceToCenter(
      this.#alive(),
      toVec3(force),
      true
    );
  }

  attach(
    desc: ColliderDesc
  ): Box3DCollider {
    this.#alive();

    return new Box3DCollider(this, this.#scene, desc);
  }

  remove(): void {
    this.#scene.removeBody(this);
  }

  #alive(): b3BodyId {
    if (!this.#scene.hasBody(this)) {
      throw new Error("The physics body was removed.");
    }

    return this.native;
  }
}

function bodyDefinition(
  module: Box3DModule,
  desc: BodyDesc
): b3BodyDef {
  const {
    kind,
    position = { x: 0, y: 0, z: 0 },
    rotation = IDENTITY_ROTATION,
    linearDamping = BODY_DEFAULTS.linearDamping,
    angularDamping = BODY_DEFAULTS.angularDamping,
    gravityScale = BODY_DEFAULTS.gravityScale,
    ccd = BODY_DEFAULTS.ccd,
    lockRotations = BODY_DEFAULTS.lockRotations
  } = desc;

  const definition = module.b3DefaultBodyDef();
  definition.type = bodyType(module, kind);
  definition.position = toVec3(position);
  definition.rotation = toQuat(rotation);
  definition.linearDamping = linearDamping;
  definition.angularDamping = angularDamping;
  definition.gravityScale = gravityScale;
  definition.isBullet = ccd;
  definition.motionLocks = {
    linearX: false,
    linearY: false,
    linearZ: false,
    angularX: lockRotations,
    angularY: lockRotations,
    angularZ: lockRotations
  };

  return definition;
}

function bodyType(
  module: Box3DModule,
  kind: BodyKind
): b3BodyType {
  switch (kind) {
    case "dynamic":
      return module.b3BodyType.b3_dynamicBody;
    case "kinematic":
      return module.b3BodyType.b3_kinematicBody;
    case "fixed":
      return module.b3BodyType.b3_staticBody;
    default:
      return kind satisfies never;
  }
}
