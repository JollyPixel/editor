// Import Third-party Dependencies
import {
  FormRows,
  type ContentBounds,
  type DeclaredParameter,
  type FieldRow,
  type FormRow,
  type LayersGrid,
  type ListItemAction,
  type SceneComponentKind,
  type SceneComponentSummary,
  type SignalKey
} from "@jolly-pixel/editor.host/scene";
import {
  COLLISION_GROUP_COUNT,
  type BodyKind
} from "@jolly-pixel/physics";
import {
  COLLIDER_SETTINGS_DEFAULTS,
  type RigidBody,
  type SceneColliderSettings,
  type SceneColliderShape,
  type SceneRigidBodySettings
} from "@jolly-pixel/physics/ecs";
import { RIGID_BODY_DEFINITION } from "@jolly-pixel/asset.scene/runtime";

// Import Internal Dependencies
import { fitCollider } from "./colliderFit.ts";
import {
  UNIT_RANGE,
  choiceOptions
} from "./rows.ts";

type ColliderType = SceneColliderShape["type"];

// CONSTANTS
const kBody = new FormRows<SceneRigidBodySettings>();
const kCollider = new FormRows<SceneColliderSettings>();
const kSize = { min: 0, step: 0.05 } as const;
const kCollisionGroups: LayersGrid = {
  set: "collision",
  count: COLLISION_GROUP_COUNT,
  columns: 4
};
const kContactParameter: DeclaredParameter = {
  name: "contact",
  type: "ActorContact"
};
const kFitToContent: ListItemAction<Readonly<SceneColliderSettings>> = {
  icon: "action-fit",
  label: "Fit to mesh",
  apply: fitCollider
};
const kBodyLabels: Readonly<Record<BodyKind, string>> = {
  dynamic: "Dynamic",
  kinematic: "Kinematic",
  fixed: "Fixed"
};
const kShapeLabels: Readonly<Record<ColliderType, string>> = {
  box: "Box",
  sphere: "Sphere",
  capsule: "Capsule"
};
const kBodyKinds = choiceOptions(kBodyLabels);
const kShapes = choiceOptions(kShapeLabels);

const kShapeRows: Readonly<
  Record<ColliderType, readonly FieldRow<SceneColliderSettings>[]>
> = {
  box: [
    kCollider.vector(["shape", "halfExtents"], "Half extents", kSize)
  ],
  sphere: [
    kCollider.number(["shape", "radius"], "Radius", kSize)
  ],
  capsule: [
    kCollider.number(["shape", "halfHeight"], "Half height", kSize),
    kCollider.number(["shape", "radius"], "Radius", kSize)
  ]
};

export const RIGID_BODY_KIND: SceneComponentKind<SceneRigidBodySettings> = {
  definition: RIGID_BODY_DEFINITION,
  label: "Rigid body",
  category: "physics",
  initialData: rigidBodyInitialData,
  icon: "actor-rigid-body",
  form: rigidBodyForm,
  describe: describeRigidBody,
  signals: () => {
    return {
      signals: [
        {
          key: "contactStarted" satisfies SignalKey<RigidBody>,
          params: [kContactParameter]
        },
        {
          key: "contactEnded" satisfies SignalKey<RigidBody>,
          params: [kContactParameter]
        }
      ],
      methods: []
    };
  }
};

function rigidBodyForm(
  data: SceneRigidBodySettings
): FormRow<SceneRigidBodySettings>[] {
  return [
    kBody.choice(["kind"], "Kind", kBodyKinds),
    kBody.list("colliders", "Colliders", {
      itemLabel: "Collider",
      seed: (bounds) => (bounds === null ?
        COLLIDER_SETTINGS_DEFAULTS :
        fittedCollider(bounds)),
      rows: colliderRows,
      actions: [kFitToContent]
    }),
    ...data.kind === "dynamic" ?
      [
        kBody.number(["gravityScale"], "Gravity scale", { step: 0.1 }),
        kBody.number(["linearDamping"], "Linear damping", kSize),
        kBody.number(["angularDamping"], "Angular damping", kSize),
        kBody.boolean(["lockRotations"], "Lock rotations"),
        kBody.boolean(["ccd"], "Continuous collision")
      ] :
      []
  ];
}

function rigidBodyInitialData(
  bounds: Readonly<ContentBounds> | null
): Partial<SceneRigidBodySettings> {
  return bounds === null ? {} : {
    colliders: [fittedCollider(bounds)]
  };
}

function describeRigidBody(
  data: SceneRigidBodySettings
): SceneComponentSummary {
  const label = `${kBodyLabels[data.kind]} body`;
  const { colliders } = data;
  if (colliders.length === 0) {
    return { label };
  }

  return {
    label,
    detail: colliders.length === 1 ?
      kShapeLabels[colliders[0].shape.type] :
      `${colliders.length} colliders`
  };
}

function fittedCollider(
  bounds: Readonly<ContentBounds>
): Readonly<SceneColliderSettings> {
  return fitCollider(COLLIDER_SETTINGS_DEFAULTS, bounds);
}

function colliderRows(
  collider: SceneColliderSettings
): FieldRow<SceneColliderSettings>[] {
  return [
    {
      ...kCollider.choice(["shape", "type"], "Shape", kShapes),
      resets: true
    },
    ...kShapeRows[collider.shape.type],
    kCollider.vector(["offset"], "Offset", { step: 0.05 }),
    kCollider.boolean(["sensor"], "Sensor"),
    kCollider.number(["friction"], "Friction", kSize),
    kCollider.number(["restitution"], "Restitution", UNIT_RANGE),
    kCollider.number(["density"], "Density", kSize),
    kCollider.layers(["groups", "memberships"], "Collision layer", kCollisionGroups),
    kCollider.layers(["groups", "filter"], "Collision mask", kCollisionGroups)
  ];
}
