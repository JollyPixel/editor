export * from "./script/Behavior.ts";
export * from "./script/ScriptDefinition.ts";
export type { BehaviorFieldDecorator } from "./script/decorators/BehaviorMetadata.ts";
export {
  EditorPreview,
  isEditorPreview,
  type BehaviorClassDecorator
} from "./script/decorators/EditorPreview.ts";
export {
  InputListener,
  type BehaviorMethodDecorator
} from "./script/decorators/InputListener.ts";
export { SceneActorComponent } from "./script/decorators/SceneActorComponent.ts";
export {
  SceneProperty,
  type ScenePropertyOptions
} from "./script/decorators/SceneProperty.ts";
export {
  ASSET_PROPERTY_TYPES,
  SCENE_PROPERTY_TYPES,
  inferScenePropertyType,
  isScriptPropertySlot,
  scriptPropertySlot,
  type AssetPropertyType,
  type ScenePropertyType,
  type BehaviorPropertyType
} from "./script/ScenePropertyValue.ts";

export type { ComponentClass } from "./types.ts";
