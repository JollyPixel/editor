// Import Third-party Dependencies
import { randomId } from "@jolly-pixel/asset.common";
import {
  LayerMask,
  scriptPropertySlot,
  Systems
} from "@jolly-pixel/ecs";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  SceneTransform,
  type SceneComponentJSON,
  type ScenePlainActorJSON
} from "../network/client.ts";
import {
  assetReferenceSchema,
  componentDataSchema,
  sceneTransformSchema
} from "../model/SceneCommand.schema.ts";
import type { SceneRefs } from "./SceneRefs.ts";

export const transformPatchSchema = z.partial(sceneTransformSchema).check(
  z.describe("rotation is in Euler angles, in degrees.")
);

export const componentSpecSchema = z.object({
  type: z.string().check(
    z.describe("Camera, Light, Model, …: read a scene to see what exists.")
  ),
  data: z.optional(componentDataSchema.check(
    z.describe("The component's settings. Default {}.")
  )),
  assets: z.optional(z.record(
    z.string(),
    z.nullable(z.union([z.string(), assetReferenceSchema]))
  ).check(z.describe("Asset slots, such as { \"model\": \"models/tree.obj\" }: " +
    "an asset id or catalog path. Default {}."))),
  references: z.optional(z.record(
    z.string(),
    z.object({
      actor: z.string(),
      component: z.optional(z.string())
    })
  ).check(z.describe("What a Script's reference fields point at, by field name: an actor " +
    "already in the scene, by name or id, and with component, one of its components, by id, " +
    "type or behavior name. Default {}.")))
});

export const actorSpecSchema = z.object({
  name: z.string(),
  visible: z.optional(z.boolean().check(z.describe("Default true."))),
  layers: z.optional(z.array(z.int().check(z.gte(0), z.lte(LayerMask.COUNT - 1))).check(
    z.describe("Render layers from 0 to 31, matched against each camera's cullingMask. Default [0].")
  )),
  transform: z.optional(transformPatchSchema.check(
    z.describe("y is up. Missing fields: position and rotation 0, scale 1.")
  )),
  components: z.optional(z.array(componentSpecSchema)),
  get children() {
    return z.optional(z.array(actorSpecSchema).check(
      z.describe("Actors added under this one.")
    ));
  }
});

export const templateSpecSchema = z.object({
  name: z.string(),
  exported: z.optional(z.boolean().check(
    z.describe("Other scenes can place instances of it. Default false.")
  )),
  components: z.optional(z.array(componentSpecSchema).check(
    z.describe("Every instance gets these components.")
  )),
  children: z.optional(z.array(actorSpecSchema).check(
    z.describe("Every instance gets these actors as its children.")
  ))
});

export const instanceSpecSchema = z.object({
  name: z.optional(z.string().check(z.describe("Default: the template's name."))),
  visible: z.optional(z.boolean().check(z.describe("Default true."))),
  transform: z.optional(transformPatchSchema.check(
    z.describe("y is up. Missing fields: position and rotation 0, scale 1.")
  ))
});

export type ComponentSpec = z.output<typeof componentSpecSchema>;

export type ActorSpec = z.output<typeof actorSpecSchema>;

export type TemplateSpec = z.output<typeof templateSpecSchema>;

export type InstanceSpec = z.output<typeof instanceSpecSchema>;

export interface AddedActor {
  id: string;
  name: string;
}

export function actorList(
  spec: ActorSpec,
  parentId: string | null,
  refs: SceneRefs
): ScenePlainActorJSON[] {
  const id = randomId();
  const actor: ScenePlainActorJSON = {
    id,
    name: spec.name,
    parentId,
    visible: spec.visible ?? true,
    ...spec.layers === undefined ? {} : Systems.captureSceneLayers(LayerMask.from(spec.layers)),
    transform: SceneTransform.create(spec.transform),
    components: (spec.components ?? []).map(
      (component) => componentJSON(component, refs)
    )
  };

  return [
    actor,
    ...(spec.children ?? []).flatMap(
      (child) => actorList(child, id, refs)
    )
  ];
}

export function componentJSON(
  spec: ComponentSpec,
  refs: SceneRefs
): SceneComponentJSON {
  const references = Object.entries(spec.references ?? {});

  return {
    id: randomId(),
    type: spec.type,
    data: spec.data ?? {},
    assets: Object.fromEntries(
      Object.entries(spec.assets ?? {}).map(
        ([slot, ref]) => [slot, refs.asset(ref)]
      )
    ),
    ...references.length === 0 ? {} : {
      bindings: Object.fromEntries(references.map(
        ([field, ref]) => [scriptPropertySlot(field), refs.reference(ref)]
      ))
    }
  };
}
