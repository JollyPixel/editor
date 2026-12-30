export {
  Points,
  type NamedPoint,
  type PointsData
} from "./Points.ts";
export { PointsDefinition } from "./PointsDefinition.ts";
export * from "./script/Behavior.ts";
export * from "./script/ScriptDefinition.ts";
export type {
  BehaviorClassDecorator,
  BehaviorFieldDecorator
} from "./script/decorators/BehaviorMetadata.ts";
export {
  EditorPreview,
  isEditorPreview
} from "./script/decorators/EditorPreview.ts";
export {
  InputListener,
  type BehaviorMethodDecorator
} from "./script/decorators/InputListener.ts";
export { Requires } from "./script/decorators/Requires.ts";
export { SceneActorComponent } from "./script/decorators/SceneActorComponent.ts";
export type { ScriptAssetTypes } from "./script/properties/BehaviorProperty.ts";
export {
  SceneProperty,
  type ScenePropertyOptions
} from "./script/decorators/SceneProperty.ts";
export type { ReferencePropertyType } from "./script/properties/ReferenceProperty.ts";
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

export type {
  ComponentClass,
  ComponentConstructor,
  ComponentOptionsArgs
} from "./types.ts";
