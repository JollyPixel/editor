// Import Third-party Dependencies
import type {
  AssetCoordinator,
  AssetReferenceData,
  AssetType
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { RefTarget } from "../../../actor/LiveRef.ts";
import type { ActorRegistry } from "../../../systems/scene/ActorRegistry.ts";
import type { ComponentBindings } from "../../../systems/scene/file/definitions/ComponentBindings.ts";
import type {
  ComponentAssets,
  ComponentIds
} from "../../../systems/scene/file/definitions/ComponentDefinition.ts";
import type {
  JSONValue,
  SceneBindingFile
} from "../../../systems/scene/file/SceneFile.ts";
import type { ScenePropertyType } from "../ScenePropertyValue.ts";
import type { AssetPropertyType } from "../scriptSlots.ts";
import type { ReferencePropertyType } from "./ReferenceProperty.ts";

export type BehaviorPropertyType =
  | ScenePropertyType
  | AssetPropertyType
  | ReferencePropertyType;

export type ScriptAssetTypes = Readonly<Record<AssetPropertyType, AssetType<unknown>>>;

export type PropertyBindings = Pick<ComponentBindings, "reference">;

export interface PropertySources {
  slot: string;
  stored: JSONValue | undefined;
  assets: Pick<ComponentAssets, "resolveSlot">;
  assetTypes: Partial<ScriptAssetTypes>;
  bindings: PropertyBindings;
}

export interface CapturedAssetSources {
  assetTypes: Partial<ScriptAssetTypes>;
  loaded: Pick<AssetCoordinator, "findReference">;
}

export interface BehaviorProperty {
  read(
    sources: PropertySources
  ): unknown;
  resolve(
    value: unknown,
    actors: Pick<ActorRegistry<any>, "find">
  ): unknown;
  capture?(
    value: unknown
  ): JSONValue | undefined;
  captureAsset?(
    value: unknown,
    sources: CapturedAssetSources
  ): AssetReferenceData | null | undefined;
  captureBinding?(
    value: unknown,
    ids: ComponentIds
  ): SceneBindingFile | null;
  relink?(
    value: unknown,
    slot: string,
    bindings: PropertyBindings
  ): RefTarget | null;
}
