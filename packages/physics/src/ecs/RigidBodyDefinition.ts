// Import Third-party Dependencies
import {
  type Actor,
  type ActorComponent,
  Systems
} from "@jolly-pixel/ecs";
import type { Vector3Like } from "@jolly-pixel/math";

// Import Internal Dependencies
import type { BodyKind } from "../PhysicsBody.ts";
import {
  collisionMask,
  type ColliderShape,
  type CollisionGroups
} from "../ColliderShape.ts";
import {
  COLLIDER_SETTINGS_DEFAULTS,
  RigidBody,
  RIGID_BODY_DEFAULTS,
  type ColliderSettings,
  type RigidBodySettings
} from "./RigidBody.ts";

// CONSTANTS
const kBodyKinds: Record<BodyKind, true> = {
  dynamic: true,
  kinematic: true,
  fixed: true
};
const kSceneShapes: Record<SceneColliderShape["type"], true> = {
  box: true,
  sphere: true,
  capsule: true
};
const kDefaultRadius = 0.5;
const kDefaultHalfHeight = 0.5;

export type SceneColliderShape = Exclude<ColliderShape, { type: "trimesh"; }>;

export interface SceneColliderSettings extends ColliderSettings {
  shape: SceneColliderShape;
}

export interface SceneRigidBodySettings extends RigidBodySettings {
  colliders: readonly Readonly<SceneColliderSettings>[];
}

export interface RigidBodyEditView extends ActorComponent<any> {
  readonly settings: Readonly<RigidBodySettings>;

  draw(
    settings: Readonly<RigidBodySettings>
  ): void;
}

export type RigidBodyEditViewClass = new (
  actor: Actor<any>,
  settings: Readonly<RigidBodySettings>
) => RigidBodyEditView;

export type SceneRigidBody = RigidBody | RigidBodyEditView;

export class RigidBodyDefinition implements Systems.ComponentDefinition<
  SceneRigidBodySettings,
  SceneRigidBody
> {
  readonly type = "RigidBody";
  readonly className = "RigidBody";
  readonly #editView: RigidBodyEditViewClass;

  constructor(
    editView: RigidBodyEditViewClass
  ) {
    this.#editView = editView;
  }

  parse(
    data: Readonly<Systems.JSONObject>
  ): SceneRigidBodySettings {
    const fields = new Systems.ComponentData(data);
    const defaults = RIGID_BODY_DEFAULTS;

    return {
      kind: fields.choice("kind", kBodyKinds, defaults.kind),
      linearDamping: fields.number("linearDamping", defaults.linearDamping),
      angularDamping: fields.number("angularDamping", defaults.angularDamping),
      gravityScale: fields.number("gravityScale", defaults.gravityScale),
      ccd: fields.boolean("ccd", defaults.ccd),
      lockRotations: fields.boolean("lockRotations", defaults.lockRotations),
      colliders: parseColliders(data.colliders)
    };
  }

  create(
    actor: Actor<any>,
    data: SceneRigidBodySettings,
    context: Systems.ComponentContext
  ): SceneRigidBody {
    return context.mode === "edit" ?
      actor.addComponentAndGet(this.#editView, data) :
      actor.addComponentAndGet(RigidBody, data);
  }

  apply(
    component: SceneRigidBody,
    data: SceneRigidBodySettings
  ): boolean {
    if (component instanceof RigidBody) {
      return false;
    }
    component.draw(data);

    return true;
  }

  owns(
    component: ActorComponent<any>
  ): component is RigidBody {
    return component.constructor === RigidBody &&
      (component as RigidBody).settings.colliders.every(
        (collider) => collider.shape.type !== "trimesh"
      );
  }

  capture(
    component: SceneRigidBody
  ): Systems.JSONObject {
    const { colliders, ...body } = component.settings;

    return {
      ...body,
      colliders: colliders.map(captureCollider)
    };
  }
}

function parseColliders(
  value: Systems.JSONValue | undefined
): SceneColliderSettings[] {
  if (!Array.isArray(value)) {
    return [COLLIDER_SETTINGS_DEFAULTS];
  }

  return value
    .filter(Systems.isJSONObject)
    .map((collider) => parseCollider(new Systems.ComponentData(collider)));
}

function parseCollider(
  fields: Systems.ComponentData
): SceneColliderSettings {
  const defaults = COLLIDER_SETTINGS_DEFAULTS;

  return {
    shape: parseShape(
      fields.object("shape") ?? new Systems.ComponentData({})
    ),
    offset: parseVector(fields, "offset", defaults.offset),
    friction: fields.number("friction", defaults.friction),
    restitution: fields.number("restitution", defaults.restitution),
    density: fields.number("density", defaults.density),
    sensor: fields.boolean("sensor", defaults.sensor),
    groups: parseGroups(fields.object("groups"), defaults.groups)
  };
}

function captureCollider(
  collider: Readonly<ColliderSettings>
): Systems.JSONObject {
  const {
    shape, offset, groups, ...material
  } = collider;
  if (shape.type === "trimesh") {
    throw new TypeError("A trimesh collider cannot be saved in a scene.");
  }

  return {
    ...material,
    shape: captureShape(shape),
    offset: { ...offset },
    groups: { ...groups }
  };
}

function parseGroups(
  fields: Systems.ComponentData | null,
  fallback: Readonly<CollisionGroups>
): CollisionGroups {
  if (fields === null) {
    return { ...fallback };
  }

  return {
    memberships: collisionMask(fields.number("memberships", fallback.memberships)),
    filter: collisionMask(fields.number("filter", fallback.filter))
  };
}

function parseShape(
  fields: Systems.ComponentData
): SceneColliderShape {
  const { shape } = COLLIDER_SETTINGS_DEFAULTS;
  const type = fields.choice("type", kSceneShapes, shape.type);
  switch (type) {
    case "box":
      return {
        type,
        halfExtents: parseVector(fields, "halfExtents", shape.halfExtents)
      };
    case "sphere":
      return {
        type,
        radius: fields.number("radius", kDefaultRadius)
      };
    case "capsule":
      return {
        type,
        halfHeight: fields.number("halfHeight", kDefaultHalfHeight),
        radius: fields.number("radius", kDefaultRadius)
      };
    default:
      return type satisfies never;
  }
}

function captureShape(
  shape: SceneColliderShape
): Systems.JSONObject {
  switch (shape.type) {
    case "box":
      return {
        type: shape.type,
        halfExtents: { ...shape.halfExtents }
      };
    case "sphere":
      return {
        type: shape.type,
        radius: shape.radius
      };
    case "capsule":
      return {
        type: shape.type,
        halfHeight: shape.halfHeight,
        radius: shape.radius
      };
    default:
      return shape satisfies never;
  }
}

function parseVector(
  fields: Systems.ComponentData,
  key: string,
  fallback: Vector3Like
): Vector3Like {
  const vector = fields.object(key);

  return {
    x: vector?.number("x", fallback.x) ?? fallback.x,
    y: vector?.number("y", fallback.y) ?? fallback.y,
    z: vector?.number("z", fallback.z) ?? fallback.z
  };
}
