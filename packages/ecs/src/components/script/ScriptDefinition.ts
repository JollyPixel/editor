// Import Third-party Dependencies
import {
  AssetType,
  type AssetReferenceData
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  type Actor,
  actorInternals
} from "../../actor/Actor.ts";
import {
  ComponentData,
  isJSONObject
} from "../../systems/scene/file/definitions/ComponentData.ts";
import type {
  ComponentAssetTypes,
  ComponentContext,
  ComponentDefinition,
  ComponentIds,
  ComponentReferences
} from "../../systems/scene/file/definitions/ComponentDefinition.ts";
import type { ComponentBindings } from "../../systems/scene/file/definitions/ComponentBindings.ts";
import type {
  JSONObject,
  SceneBindingFile,
  SceneComponentFile
} from "../../systems/scene/file/SceneFile.ts";
import type { ActorComponent } from "../../actor/ActorComponent.ts";
import {
  Behavior,
  type BehaviorOptions
} from "./Behavior.ts";
import {
  getBehaviorMetadata,
  type BehaviorPropertyMetadata
} from "./decorators/BehaviorMetadata.ts";
import { isEditorPreview } from "./decorators/EditorPreview.ts";
import type {
  PropertySources,
  ScriptAssetTypes
} from "./properties/BehaviorProperty.ts";
import {
  isScriptPropertySlot,
  SCRIPT_COMPONENT_TYPE,
  scriptPropertySlot
} from "./scriptSlots.ts";

export type BehaviorConstructor = new (
  actor: Actor<any>,
  options?: BehaviorOptions
) => Behavior<any>;

export type ScriptModule = Readonly<Record<string, unknown>>;

export type ScriptAssets = {
  script: ScriptModule;
};

export interface ScriptData {
  behavior: string;
  properties: Readonly<JSONObject>;
}

export interface ScriptDefinitionOptions {
  /**
   * Asset type each asset property type loads, such as `SoundAssetType` for
   * `Sound`. Without it, asset properties stay `null`.
   * @default {}
   */
  assetTypes?: ScriptAssetTypes;
}

export type ScriptPropertySources = Pick<PropertySources, "assets" | "bindings">;

interface BehaviorOrigin {
  readonly name: string;
  readonly script: AssetReferenceData | null;
}

// CONSTANTS
export const SCRIPT_MODULE_ASSET = new AssetType<ScriptModule>("script");

export class ScriptDefinition implements ComponentDefinition<
  ScriptData,
  Behavior<any>,
  ScriptAssets
> {
  readonly type = SCRIPT_COMPONENT_TYPE;
  readonly assets: ComponentAssetTypes<ScriptAssets> = {
    script: SCRIPT_MODULE_ASSET
  };

  #registered: ScriptModule;
  #assetTypes: Partial<ScriptAssetTypes>;
  #origins = new WeakMap<object, BehaviorOrigin>();

  constructor(
    behaviors: Readonly<Record<string, BehaviorConstructor>> = {},
    options: ScriptDefinitionOptions = {}
  ) {
    this.#registered = { ...behaviors };
    this.#assetTypes = { ...options.assetTypes };
    this.#remember(this.#registered, null);
  }

  parse(
    data: Readonly<JSONObject>
  ): ScriptData {
    const fields = new ComponentData(data);
    const properties = data.properties;

    return {
      behavior: fields.string("behavior", ""),
      properties: isJSONObject(properties) ? properties : {}
    };
  }

  create(
    actor: Actor<any>,
    data: ScriptData,
    context: ComponentContext<ScriptAssets>
  ): Behavior<any> | null {
    if (context.mode === "edit") {
      return null;
    }

    const { assets } = context;
    const module = assets.resolve("script");
    if (module !== null) {
      this.#remember(module, assets.reference("script"));
    }

    const behavior = this.#findBehavior(module ?? this.#registered, data.behavior);
    if (behavior === null) {
      actor.world.logger.child({
        namespace: "ecs.behavior"
      }).warn("Unregistered behavior skipped", {
        behavior: data.behavior,
        actor: actor.name
      });

      return null;
    }

    return actor.addComponentAndGet(behavior, {
      properties: this.#properties(behavior, data, context)
    });
  }

  createPreview(
    actor: Actor<any>,
    data: ScriptData,
    module: ScriptModule,
    sources: ScriptPropertySources
  ): Behavior<any> | null {
    const behavior = this.#findBehavior(module, data.behavior);
    if (behavior === null || !isEditorPreview(behavior)) {
      return null;
    }

    return actorInternals.components(actor).contain(behavior.name, () => actor.addComponentAndGet(behavior, {
      properties: this.#properties(behavior, data, sources),
      previewing: true
    }));
  }

  slotType(
    slot: string,
    reference: AssetReferenceData
  ): AssetType<unknown> | null {
    if (!isScriptPropertySlot(slot)) {
      return null;
    }

    return Object.values(this.#assetTypes).find(
      (type) => type.kind.value === reference.kind
    ) ?? null;
  }

  owns(
    component: ActorComponent<any>
  ): component is Behavior<any> {
    return this.#origins.has(component.constructor);
  }

  capture(
    component: Behavior<any>,
    stored: Readonly<JSONObject> = {}
  ): JSONObject {
    const properties: JSONObject = {};
    for (const [name, { property }] of this.#declared(component)) {
      const value = property.capture?.(Reflect.get(component, name));
      if (value !== undefined) {
        properties[name] = value;
      }
    }

    return {
      behavior: new ComponentData(stored).string(
        "behavior",
        this.#origins.get(component.constructor)?.name ?? ""
      ),
      properties
    };
  }

  captureReferences(
    component: Behavior<any>,
    ids: ComponentIds,
    stored: Pick<SceneComponentFile, "assets">
  ): ComponentReferences {
    const { assetCoordinator } = component.actor.world;
    const script = stored.assets.script ??
      this.#origins.get(component.constructor)?.script ??
      null;
    const assets: Record<string, AssetReferenceData | null> = script === null ? {} : { script };
    const bindings: Record<string, SceneBindingFile | null> = {};
    for (const [name, { property }] of this.#declared(component)) {
      const value: unknown = Reflect.get(component, name);
      const asset = property.captureAsset?.(value, {
        assetTypes: this.#assetTypes,
        loaded: assetCoordinator
      });
      const binding = property.captureBinding?.(value, ids);
      if (asset !== undefined) {
        assets[scriptPropertySlot(name)] = asset;
      }
      if (binding !== undefined) {
        bindings[scriptPropertySlot(name)] = binding;
      }
    }

    return {
      assets,
      bindings
    };
  }

  relink(
    component: Behavior<any>,
    bindings: Pick<ComponentBindings, "reference">
  ): void {
    for (const [name, { property }] of this.#declared(component)) {
      const target = property.relink?.(
        Reflect.get(component, name),
        scriptPropertySlot(name),
        bindings
      );
      if (target !== undefined) {
        Reflect.set(component, name, target);
      }
    }
  }

  #properties(
    behavior: BehaviorConstructor,
    data: ScriptData,
    { assets, bindings }: ScriptPropertySources
  ): Record<string, unknown> {
    const properties: Record<string, unknown> = Object.create(null);
    for (const [name, { property }] of this.#declared(behavior.prototype)) {
      const value = property.read({
        slot: scriptPropertySlot(name),
        stored: Object.hasOwn(data.properties, name) ? data.properties[name] : undefined,
        assets,
        assetTypes: this.#assetTypes,
        bindings
      });
      if (value !== undefined) {
        properties[name] = value;
      }
    }

    return properties;
  }

  #remember(
    module: ScriptModule,
    script: AssetReferenceData | null
  ): void {
    for (const name of Object.keys(module)) {
      const behavior = this.#findBehavior(module, name);
      if (behavior !== null && !this.#origins.has(behavior)) {
        this.#origins.set(behavior, {
          name,
          script
        });
      }
    }
  }

  * #declared(
    behavior: Behavior<any>
  ): IterableIterator<[name: string, metadata: BehaviorPropertyMetadata]> {
    for (const [name, metadata] of getBehaviorMetadata(behavior)?.properties ?? []) {
      if (typeof name === "string") {
        yield [name, metadata];
      }
    }
  }

  #findBehavior(
    module: ScriptModule,
    name: string
  ): BehaviorConstructor | null {
    const exported: unknown = Object.hasOwn(module, name) ? module[name] : undefined;

    return typeof exported === "function" && exported.prototype instanceof Behavior ?
      exported as BehaviorConstructor :
      null;
  }
}
