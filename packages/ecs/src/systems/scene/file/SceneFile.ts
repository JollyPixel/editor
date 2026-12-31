// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { RenderHintsJSON } from "../../../actor/RenderHints.ts";

export type JSONValue =
  | string
  | number
  | boolean
  | null
  | JSONValue[]
  | { [key: string]: JSONValue; };

export type JSONObject = { [key: string]: JSONValue; };

export interface Vector3JSON {
  x: number;
  y: number;
  z: number;
}

export type ColorJSON = string;

export interface SceneTransformFile {
  position: Vector3JSON;
  /**
   * Euler angles in degrees, XYZ order.
   */
  rotation: Vector3JSON;
  scale: Vector3JSON;
}

export const SCENE_ACTOR_ACTIONS = ["show", "hide", "toggle", "destroy"] as const;

export type SceneActorAction = typeof SCENE_ACTOR_ACTIONS[number];

export interface SceneGameSignalFile {
  script: AssetReferenceData;
  /**
   * Name the script exports it under.
   */
  name: string;
}

export interface SceneMethodEffectFile {
  /**
   * Id of the component whose method is called.
   */
  target: string;
  method: string;
}

export interface SceneActionEffectFile {
  /**
   * Id of the actor the action applies to.
   */
  actor: string;
  action: SceneActorAction;
}

export interface SceneEmitEffectFile {
  /**
   * The game signal emitted with the arguments of `signal`.
   */
  emit: SceneGameSignalFile;
}

export interface SceneSignalSourceFile {
  /**
   * Field of the component holding a `SignalEvent`.
   */
  signal: string;
}

export interface SceneGameSourceFile {
  /**
   * The game signal the component listens to.
   */
  on: SceneGameSignalFile;
}

export interface SceneConnectionOptionsFile {
  /**
   * Disconnects after the first emit.
   */
  once?: boolean;
}

export type SceneReceiverEffectFile = SceneMethodEffectFile | SceneActionEffectFile;

export type SceneConnectionBodyFile = SceneConnectionOptionsFile & (
  | SceneSignalSourceFile & (SceneReceiverEffectFile | SceneEmitEffectFile)
  | SceneGameSourceFile & SceneReceiverEffectFile
);

export type SceneConnectionFile = SceneConnectionBodyFile & {
  /**
   * Unique among the connections of its component.
   */
  id: string;
};

export interface SceneFieldBindingFile {
  component: string;
  output: string;
}

export interface SceneComponentBindingFile {
  component: string;
}

export interface SceneActorBindingFile {
  actor: string;
}

export type SceneBindingFile =
  | SceneFieldBindingFile
  | SceneComponentBindingFile
  | SceneActorBindingFile;

export interface SceneComponentFile {
  id: string;
  type: string;
  data: JSONObject;
  assets: Record<string, AssetReferenceData | null>;
  /**
   * What the signals of this component call and the game signals it listens
   * to, in play mode only.
   */
  connections?: SceneConnectionFile[];
  bindings?: Record<string, SceneBindingFile | null>;
}

export interface SceneAnchorFile {
  /**
   * A component of the actor's parent.
   */
  component: string;
  key: string;
}

export interface SceneActorOverrideFile {
  name?: string;
  visible?: boolean;
  layers?: number;
  transform?: Partial<SceneTransformFile>;
}

export interface SceneComponentOverrideFile {
  /**
   * Top-level fields that replace those of the component data.
   */
  data?: JSONObject;
  assets?: Record<string, AssetReferenceData | null>;
  bindings?: Record<string, SceneBindingFile | null>;
  /**
   * Keyed by connection id: adds a connection, replaces the one of the same
   * id, or removes it with `null`.
   */
  connections?: Record<string, SceneConnectionBodyFile | null>;
}

export interface SceneOverridesFile {
  /**
   * Keyed by the path of the actor below the instance.
   */
  actors?: Record<string, SceneActorOverrideFile>;
  /**
   * Keyed by the path of the component below the instance.
   */
  components?: Record<string, SceneComponentOverrideFile>;
}

export interface SceneTemplateReference {
  id: string;
  scene?: AssetReferenceData;
}

export interface SceneTemplateFile {
  id: string;
  name: string;
  components: SceneComponentFile[];
  actors: SceneActorFile[];
  /**
   * Hints for every instance, over the hints of the instance itself.
   */
  render?: RenderHintsJSON;
}

export interface SceneActorFile {
  id: string;
  name: string;
  parentId: string | null;
  visible: boolean;
  /**
   * The bits of a `LayerMask`.
   * @default 1
   */
  layers?: number;
  /**
   * Relative to the anchor when the actor has one, else to its parent.
   */
  transform: SceneTransformFile;
  components: SceneComponentFile[];
  /**
   * A scene expanded under this actor.
   */
  prefab?: AssetReferenceData;
  template?: SceneTemplateReference;
  /**
   * Changes to the actors and components `prefab` or `template` expands.
   */
  overrides?: SceneOverridesFile;
  anchor?: SceneAnchorFile;
  /**
   * Over the hints inherited from the parent actor. Play mode only.
   */
  render?: RenderHintsJSON;
}

export interface EnvironmentReferenceData extends AssetReferenceData {
  readonly kind: "environment";
}

export interface SceneFile {
  version: 1;
  /**
   * The environment the scene renders in. `null` renders the default preset.
   */
  environment: EnvironmentReferenceData | null;
  /**
   * Every actor in tree order: an actor follows its parent and siblings
   * follow their display order.
   */
  actors: SceneActorFile[];
  templates?: SceneTemplateFile[];
}
