// Import Third-party Dependencies
import type { Infer } from "@jolly-pixel/network";

// Import Internal Dependencies
import type {
  assetReferenceSchema,
  sceneActorOverrideSchema,
  sceneActorTransformSchema,
  sceneActorSchema,
  sceneAnchorSchema,
  sceneBindingSchema,
  sceneCommandSchema,
  sceneComponentOverrideSchema,
  sceneComponentSchema,
  sceneConnectionBodySchema,
  sceneConnectionSchema,
  sceneEnvironmentSchema,
  sceneFolderSchema,
  sceneNodeSchema,
  sceneOverridesSchema,
  sceneGameSignalSchema,
  sceneRenderHintsSchema,
  sceneSnapshotSchema,
  sceneTemplateReferenceSchema,
  sceneTemplateSchema,
  sceneTransformPatchSchema,
  sceneTransformSchema,
  vector3Schema
} from "./SceneCommand.schema.ts";

export type JSONValue =
  | string
  | number
  | boolean
  | null
  | JSONArray
  | JSONObject;

export interface JSONArray extends Array<JSONValue> {}

export interface JSONObject {
  [key: string]: JSONValue;
}

export type DeepReadonly<T> = T extends readonly (infer TItem)[] ?
  readonly DeepReadonly<TItem>[] :
  T extends object ? { readonly [TKey in keyof T]: DeepReadonly<T[TKey]>; } : T;

export type Vector3JSON = Infer<typeof vector3Schema>;
export type SceneTransformJSON = Infer<typeof sceneTransformSchema>;
export type SceneTransformPatch = Infer<typeof sceneTransformPatchSchema>;
export type SceneTransformField = keyof SceneTransformJSON;
export type SceneActorTransformJSON = Infer<typeof sceneActorTransformSchema>;
export type AssetReferenceJSON = Infer<typeof assetReferenceSchema>;
export type SceneAnchorJSON = Infer<typeof sceneAnchorSchema>;
export type SceneTemplateReferenceJSON = Infer<typeof sceneTemplateReferenceSchema>;
export type SceneComponentJSON = Infer<typeof sceneComponentSchema>;
export type SceneConnectionJSON = Infer<typeof sceneConnectionSchema>;
export type SceneConnectionBodyJSON = Infer<typeof sceneConnectionBodySchema>;
export type SceneGameSignalJSON = Infer<typeof sceneGameSignalSchema>;
export type SceneBindingJSON = Infer<typeof sceneBindingSchema>;
export type SceneTemplateJSON = Infer<typeof sceneTemplateSchema>;
export type ScenePlainActorJSON = Infer<typeof sceneActorSchema>;
export type SceneActorJSON = ScenePlainActorJSON | SceneTemplateJSON;
export type SceneFolderJSON = Infer<typeof sceneFolderSchema>;
export type SceneNodeJSON = Infer<typeof sceneNodeSchema>;
export type SceneActorPlacement = Pick<SceneActorJSON, "parentId" | "anchor">;
export type SceneActorOverrideJSON = Infer<typeof sceneActorOverrideSchema>;
export type SceneComponentOverrideJSON = Infer<typeof sceneComponentOverrideSchema>;
export type SceneOverridesJSON = Infer<typeof sceneOverridesSchema>;
export type SceneEnvironmentJSON = Infer<typeof sceneEnvironmentSchema>;
export type SceneRenderHintsJSON = Infer<typeof sceneRenderHintsSchema>;

export interface SceneTemplateGameJSON {
  id: string;
  name: string;
  components: SceneComponentJSON[];
  actors: SceneActorJSON[];
  render?: SceneRenderHintsJSON;
}

export type SceneTransformView = DeepReadonly<SceneTransformJSON>;
export type SceneActorView = DeepReadonly<SceneActorJSON>;
export type ScenePlainActorView = DeepReadonly<ScenePlainActorJSON>;
export type SceneTemplateView = DeepReadonly<SceneTemplateJSON>;
export type SceneFolderView = DeepReadonly<SceneFolderJSON>;
export type SceneNodeView = DeepReadonly<SceneNodeJSON>;
export type SceneComponentView = DeepReadonly<SceneComponentJSON>;
export type SceneConnectionView = DeepReadonly<SceneConnectionJSON>;
export type SceneConnectionBodyView = DeepReadonly<SceneConnectionBodyJSON>;
export type SceneEnvironmentView = DeepReadonly<SceneEnvironmentJSON>;
export type SceneOverridesView = DeepReadonly<SceneOverridesJSON>;

export type SceneCommand = Infer<typeof sceneCommandSchema>;
export type SceneCommandAction = SceneCommand["action"];
export type SceneSnapshot = Infer<typeof sceneSnapshotSchema>;
