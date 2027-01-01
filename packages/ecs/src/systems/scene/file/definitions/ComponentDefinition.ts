// Import Third-party Dependencies
import type {
  AssetReferenceData,
  AssetType
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { Actor } from "../../../../actor/Actor.ts";
import type { ActorComponent } from "../../../../actor/ActorComponent.ts";
import type {
  JSONObject,
  SceneBindingFile,
  SceneComponentFile
} from "../SceneFile.ts";
import type { ComponentAnchors } from "./ComponentAnchors.ts";
import type { ComponentBindings } from "./ComponentBindings.ts";

export type SceneMode = "edit" | "play";

export type ComponentAssetValues = Record<string, unknown>;

export type ComponentAssetTypes<TAssets extends ComponentAssetValues> = {
  readonly [TSlot in keyof TAssets]: AssetType<TAssets[TSlot]>;
};

export interface ComponentAssetResolver {
  resolve<TValue>(
    reference: AssetReferenceData,
    type: AssetType<TValue>
  ): TValue | null;
}

export class ComponentAssets<
  TAssets extends ComponentAssetValues = ComponentAssetValues
> {
  #types: ComponentAssetTypes<TAssets>;
  #references: Readonly<Record<string, AssetReferenceData | null>>;
  #resolver: ComponentAssetResolver;

  constructor(
    types: ComponentAssetTypes<TAssets>,
    references: Readonly<Record<string, AssetReferenceData | null>>,
    resolver: ComponentAssetResolver
  ) {
    this.#types = types;
    this.#references = references;
    this.#resolver = resolver;
  }

  has(
    slot: string
  ): boolean {
    return this.reference(slot) !== null;
  }

  reference(
    slot: string
  ): AssetReferenceData | null {
    return this.#references[slot] ?? null;
  }

  resolve<TSlot extends keyof TAssets & string>(
    slot: TSlot
  ): TAssets[TSlot] | null {
    const reference = this.reference(slot);

    return reference === null ?
      null :
      this.#resolver.resolve(reference, this.#types[slot]);
  }

  resolveSlot<TValue>(
    slot: string,
    type: AssetType<TValue>
  ): TValue | null {
    const reference = this.reference(slot);

    return reference === null || reference.kind !== type.kind.value ?
      null :
      this.#resolver.resolve(reference, type);
  }
}

export interface ComponentContext<
  TAssets extends ComponentAssetValues = ComponentAssetValues
> {
  readonly mode: SceneMode;
  readonly preview: boolean;
  readonly assets: ComponentAssets<TAssets>;
  readonly bindings: ComponentBindings;
}

export type ComponentIds = (
  component: ActorComponent<any>
) => string | null;

export interface ComponentReferences {
  readonly assets: Readonly<Record<string, AssetReferenceData | null>>;
  readonly bindings: Readonly<Record<string, SceneBindingFile | null>>;
}

export interface ComponentDefinition<
  TData = unknown,
  TComponent extends ActorComponent = ActorComponent,
  TAssets extends ComponentAssetValues = ComponentAssetValues
> {
  readonly type: string;
  /**
   * Name of the class `create` builds in play mode, as a script imports it.
   */
  readonly className?: string;
  readonly assets?: ComponentAssetTypes<TAssets>;
  readonly previewable?: boolean;
  /**
   * What a scene connection can call on the component by name, without the
   * arguments of the signal.
   */
  readonly methods?: Readonly<Record<string, (component: TComponent) => void>>;

  parse(
    data: Readonly<JSONObject>
  ): TData;
  create(
    actor: Actor<any>,
    data: TData,
    context: ComponentContext<TAssets>
  ): TComponent | null;
  apply?(
    component: TComponent,
    data: TData
  ): boolean | void;
  owns?(
    component: ActorComponent<any>
  ): component is TComponent;
  capture?(
    component: TComponent,
    stored: Readonly<JSONObject>
  ): JSONObject;
  captureReferences?(
    component: TComponent,
    ids: ComponentIds,
    stored: Readonly<SceneComponentFile>
  ): ComponentReferences;
  relink?(
    component: TComponent,
    bindings: ComponentBindings
  ): void;
  slotType?(
    slot: string,
    reference: AssetReferenceData
  ): AssetType<unknown> | null;
  anchors?(
    component: TComponent
  ): ComponentAnchors;
}
