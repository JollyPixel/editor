// Import Third-party Dependencies
import {
  AssetType,
  type AssetReferenceData
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { Actor } from "../../actor/Actor.ts";
import {
  ComponentData,
  isJSONObject
} from "../../systems/scene/file/definitions/ComponentData.ts";
import type {
  ComponentAssetTypes,
  ComponentContext,
  ComponentDefinition,
  ComponentIds
} from "../../systems/scene/file/definitions/ComponentDefinition.ts";
import type { ComponentBindings } from "../../systems/scene/file/definitions/ComponentBindings.ts";
import type {
  JSONObject,
  SceneBindingFile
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
  scriptPropertySlot
} from "./ScenePropertyValue.ts";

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

// CONSTANTS
export const SCRIPT_COMPONENT_TYPE = "Script";
export const SCRIPT_MODULE_ASSET = new AssetType<ScriptModule>("script");

const kPreviewHooks = ["awake", "start", "update", "fixedStep"] as const;
const kPreviewBehaviors = new WeakMap<BehaviorConstructor, BehaviorConstructor>();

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
  #names = new WeakMap<object, string>();
  #assetTypes: Partial<ScriptAssetTypes>;

  constructor(
    behaviors: Readonly<Record<string, BehaviorConstructor>> = {},
    options: ScriptDefinitionOptions = {}
  ) {
    this.#registered = { ...behaviors };
    this.#assetTypes = { ...options.assetTypes };
    for (const [name, behavior] of Object.entries(behaviors)) {
      this.#names.set(behavior, name);
    }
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

    const behavior = this.#behavior(
      data.behavior,
      context.assets.resolve("script") ?? this.#registered
    );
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
    const behavior = this.#behavior(data.behavior, module);
    if (behavior === null || !isEditorPreview(behavior)) {
      return null;
    }

    const { name } = behavior;
    function stop(
      owner: Actor<any>,
      error: unknown
    ): void {
      owner.world.logger.child({
        namespace: "ecs.behavior"
      }).error("Preview behavior stopped", {
        behavior: name,
        actor: owner.name,
        error
      });
    }

    let contained = kPreviewBehaviors.get(behavior);
    if (contained === undefined) {
      contained = class extends behavior {};
      Object.defineProperty(contained, "name", {
        value: name
      });
      for (const hook of kPreviewHooks) {
        const run: unknown = Reflect.get(behavior.prototype, hook);
        if (typeof run === "function") {
          Object.defineProperty(contained.prototype, hook, {
            configurable: true,
            writable: true,
            value(this: Behavior<any>, ...args: unknown[]): void {
              try {
                run.apply(this, args);
              }
              catch (error) {
                this.needUpdate = false;
                this.markDestructionPending();
                stop(this.actor, error);
              }
            }
          });
        }
      }
      kPreviewBehaviors.set(behavior, contained);
    }

    try {
      return actor.addComponentAndGet(contained, {
        properties: this.#properties(behavior, data, sources),
        previewing: true
      });
    }
    catch (error) {
      stop(actor, error);

      return null;
    }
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
    return this.#names.has(component.constructor);
  }

  capture(
    component: Behavior<any>
  ): JSONObject {
    const properties: JSONObject = {};
    for (const [name, { property }] of this.#declared(Object.getPrototypeOf(component))) {
      const value = property.capture?.(Reflect.get(component, name));
      if (value !== undefined) {
        properties[name] = value;
      }
    }

    return {
      behavior: this.#names.get(component.constructor) ?? "",
      properties
    };
  }

  captureBindings(
    component: Behavior<any>,
    ids: ComponentIds
  ): Record<string, SceneBindingFile | null> {
    const bindings: Record<string, SceneBindingFile | null> = {};
    for (const [name, { property }] of this.#declared(Object.getPrototypeOf(component))) {
      const binding = property.captureBinding?.(Reflect.get(component, name), ids);
      if (binding !== undefined) {
        bindings[scriptPropertySlot(name)] = binding;
      }
    }

    return bindings;
  }

  relink(
    component: Behavior<any>,
    bindings: Pick<ComponentBindings, "reference">
  ): void {
    for (const [name, { property }] of this.#declared(Object.getPrototypeOf(component))) {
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

  * #declared(
    prototype: object
  ): IterableIterator<[name: string, metadata: BehaviorPropertyMetadata]> {
    for (const [name, metadata] of getBehaviorMetadata(prototype)?.properties ?? []) {
      if (typeof name === "string") {
        yield [name, metadata];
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

  #behavior(
    name: string,
    module: ScriptModule
  ): BehaviorConstructor | null {
    const exported: unknown = Object.hasOwn(module, name) ? module[name] : undefined;
    if (
      typeof exported !== "function" ||
      !(exported.prototype instanceof Behavior)
    ) {
      return null;
    }
    this.#names.set(exported, name);

    return exported as BehaviorConstructor;
  }
}
