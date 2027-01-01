// Import Third-party Dependencies
import {
  commandVariant,
  minProperties
} from "@jolly-pixel/network";
import {
  LayerMask,
  Systems
} from "@jolly-pixel/ecs";
import * as z from "zod/mini";

// Import Internal Dependencies
import type { JSONValue } from "./types.ts";
import { SCENE_ENVIRONMENT_KIND } from "./kinds.ts";

// CONSTANTS
const kIdSchema = z.string().check(z.minLength(1));
const kNullableIdSchema = z.nullable(kIdSchema);
const kBeforeIdSchema = z.optional(kIdSchema);
const kPathSchema = z.string().check(z.regex(/^[^/]+(?:\/[^/]+)*$/));
const kLayersSchema = z.int().check(z.gte(LayerMask.NONE.bits), z.lte(LayerMask.ALL.bits));

const kJSONValueSchema: z.ZodMiniType<JSONValue> = z.lazy(() => z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(kJSONValueSchema),
  z.record(z.string(), kJSONValueSchema)
]));

export const vector3Schema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number()
});

const kTransformShape = {
  position: vector3Schema,
  rotation: vector3Schema,
  scale: vector3Schema
};

export const sceneTransformSchema = z.object(kTransformShape);

export const sceneActorTransformSchema = z.object({
  id: kIdSchema,
  transform: sceneTransformSchema
});

export const sceneTransformPatchSchema = minProperties(
  z.partial(z.strictObject(kTransformShape)),
  1
);

export const assetReferenceSchema = z.object({
  id: kIdSchema,
  kind: z.string()
});

export const sceneTemplateReferenceSchema = z.object({
  id: kIdSchema,
  scene: z.optional(assetReferenceSchema)
});

export const sceneAnchorSchema = z.object({
  component: kIdSchema,
  key: kIdSchema
});

export const componentDataSchema = z.record(z.string(), kJSONValueSchema);

export const componentAssetsSchema = z.record(
  z.string(),
  z.nullable(assetReferenceSchema)
);

const kMemberSchema = z.string().check(z.minLength(1));

export const sceneGameSignalSchema = z.object({
  script: assetReferenceSchema,
  name: kMemberSchema
});

const kOptionsShape = {
  once: z.optional(z.boolean())
};
const kMethodShape = {
  target: kIdSchema,
  method: kMemberSchema,
  ...kOptionsShape
};
const kActionShape = {
  actor: kIdSchema,
  action: z.enum(Systems.SCENE_ACTOR_ACTIONS),
  ...kOptionsShape
};

export const sceneConnectionBodySchema = z.union([
  z.object({ signal: kMemberSchema, ...kMethodShape }),
  z.object({ signal: kMemberSchema, ...kActionShape }),
  z.object({ signal: kMemberSchema, emit: sceneGameSignalSchema, ...kOptionsShape }),
  z.object({ on: sceneGameSignalSchema, ...kMethodShape }),
  z.object({ on: sceneGameSignalSchema, ...kActionShape })
]);

export const sceneConnectionSchema = z.intersection(
  sceneConnectionBodySchema,
  z.object({ id: kIdSchema })
);

export const sceneBindingSchema = z.union([
  z.object({
    component: kIdSchema,
    output: kIdSchema
  }),
  z.strictObject({
    component: kIdSchema
  }),
  z.strictObject({
    actor: kIdSchema
  })
]);

export const componentBindingsSchema = z.record(
  z.string(),
  z.nullable(sceneBindingSchema)
);

export const sceneComponentSchema = z.object({
  id: kIdSchema,
  type: z.string().check(z.minLength(1)),
  data: componentDataSchema,
  assets: componentAssetsSchema,
  connections: z.optional(z.array(sceneConnectionSchema)),
  bindings: z.optional(componentBindingsSchema)
});

const kActorOverrideFieldSchema = z.keyof(z.object({
  name: z.string(),
  visible: z.boolean(),
  layers: kLayersSchema,
  ...kTransformShape
}));

export const sceneActorOverrideSchema = z.strictObject({
  name: z.optional(z.string()),
  visible: z.optional(z.boolean()),
  layers: z.optional(kLayersSchema),
  transform: z.optional(z.partial(z.strictObject(kTransformShape)))
});

export const sceneComponentOverrideSchema = z.strictObject({
  data: z.optional(componentDataSchema),
  assets: z.optional(componentAssetsSchema),
  bindings: z.optional(componentBindingsSchema),
  connections: z.optional(z.record(kIdSchema, z.nullable(sceneConnectionBodySchema)))
});

export const sceneOverridesSchema = z.strictObject({
  actors: z.optional(z.record(kPathSchema, sceneActorOverrideSchema)),
  components: z.optional(z.record(kPathSchema, sceneComponentOverrideSchema))
});

export const sceneRenderHintsSchema = z.strictObject({
  static: z.optional(z.boolean()),
  batch: z.optional(z.boolean())
});

export const sceneActorSchema = z.object({
  kind: z.optional(z.literal("actor")),
  id: kIdSchema,
  name: z.string(),
  parentId: kNullableIdSchema,
  visible: z.boolean(),
  layers: z.optional(kLayersSchema),
  transform: sceneTransformSchema,
  components: z.array(sceneComponentSchema),
  prefab: z.optional(assetReferenceSchema),
  template: z.optional(sceneTemplateReferenceSchema),
  exported: z.optional(z.never()),
  render: z.optional(sceneRenderHintsSchema),
  locked: z.optional(z.boolean()),
  overrides: z.optional(sceneOverridesSchema),
  anchor: z.optional(sceneAnchorSchema)
});

export const sceneTemplateSchema = z.object({
  kind: z.literal("template"),
  id: kIdSchema,
  name: z.string(),
  parentId: z.null(),
  visible: z.boolean(),
  layers: z.optional(kLayersSchema),
  transform: sceneTransformSchema,
  components: z.array(sceneComponentSchema),
  exported: z.optional(z.boolean()),
  render: z.optional(sceneRenderHintsSchema),
  locked: z.optional(z.boolean()),
  prefab: z.optional(z.never()),
  template: z.optional(z.never()),
  overrides: z.optional(z.never()),
  anchor: z.optional(z.never())
});

export const sceneFolderSchema = z.object({
  kind: z.literal("folder"),
  id: kIdSchema,
  name: z.string(),
  parentId: kNullableIdSchema,
  visible: z.boolean(),
  render: z.optional(sceneRenderHintsSchema),
  locked: z.optional(z.boolean())
});

export const sceneNodeSchema = z.union([
  sceneFolderSchema,
  sceneTemplateSchema,
  sceneActorSchema
]);

export const sceneEnvironmentSchema = z.nullable(z.object({
  id: kIdSchema,
  kind: z.literal(SCENE_ENVIRONMENT_KIND)
}));

export const sceneSnapshotSchema = z.object({
  environment: sceneEnvironmentSchema,
  nodes: z.array(sceneNodeSchema)
});

export const sceneCommandSchema = z.discriminatedUnion("action", [
  commandVariant("node-added", {
    nodes: z.array(sceneNodeSchema).check(z.minLength(1)),
    beforeId: kBeforeIdSchema
  }),
  commandVariant("node-removed", {
    id: kIdSchema
  }),
  commandVariant("node-moved", {
    id: kIdSchema,
    parentId: kNullableIdSchema,
    transform: z.optional(sceneTransformSchema),
    anchor: z.optional(sceneAnchorSchema),
    transforms: z.optional(z.array(sceneActorTransformSchema).check(z.minLength(1))),
    beforeId: kBeforeIdSchema
  }),
  commandVariant("node-renamed", {
    id: kIdSchema,
    name: z.string()
  }),
  commandVariant("node-visibility", {
    id: kIdSchema,
    visible: z.boolean()
  }),
  commandVariant("actor-layers-changed", {
    id: kIdSchema,
    layers: kLayersSchema
  }),
  commandVariant("actor-transformed", {
    id: kIdSchema,
    transform: sceneTransformPatchSchema
  }),
  commandVariant("component-added", {
    actorId: kIdSchema,
    component: sceneComponentSchema,
    beforeId: kBeforeIdSchema
  }),
  commandVariant("component-removed", {
    actorId: kIdSchema,
    id: kIdSchema
  }),
  commandVariant("component-moved", {
    actorId: kIdSchema,
    id: kIdSchema,
    beforeId: kBeforeIdSchema
  }),
  commandVariant("component-changed", {
    id: kIdSchema,
    data: componentDataSchema,
    unset: z.optional(z.array(z.string()))
  }),
  commandVariant("component-assets-changed", {
    id: kIdSchema,
    assets: minProperties(componentAssetsSchema, 1)
  }),
  commandVariant("component-bindings-changed", {
    id: kIdSchema,
    bindings: minProperties(componentBindingsSchema, 1)
  }),
  commandVariant("connection-added", {
    componentId: kIdSchema,
    connection: sceneConnectionSchema,
    beforeId: kBeforeIdSchema
  }),
  commandVariant("connection-changed", {
    componentId: kIdSchema,
    connection: sceneConnectionSchema
  }),
  commandVariant("connection-removed", {
    componentId: kIdSchema,
    id: kIdSchema
  }),
  commandVariant("actor-overridden", {
    id: kIdSchema,
    path: kPathSchema,
    set: z.optional(sceneActorOverrideSchema),
    unset: z.optional(z.array(kActorOverrideFieldSchema))
  }),
  commandVariant("component-overridden", {
    id: kIdSchema,
    path: kPathSchema,
    set: z.optional(sceneComponentOverrideSchema),
    unset: z.optional(z.strictObject({
      data: z.optional(z.array(z.string())),
      assets: z.optional(z.array(z.string())),
      bindings: z.optional(z.array(z.string())),
      connections: z.optional(z.array(kIdSchema))
    }))
  }),
  commandVariant("template-exported", {
    id: kIdSchema,
    exported: z.boolean()
  }),
  commandVariant("node-render-changed", {
    id: kIdSchema,
    render: sceneRenderHintsSchema
  }),
  commandVariant("node-lock-changed", {
    id: kIdSchema,
    locked: z.boolean()
  }),
  commandVariant("environment-changed", {
    environment: sceneEnvironmentSchema
  })
]);
