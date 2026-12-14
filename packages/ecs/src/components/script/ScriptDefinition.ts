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
  ComponentAssets,
  ComponentAssetTypes,
  ComponentContext,
  ComponentDefinition
} from "../../systems/scene/file/definitions/ComponentDefinition.ts";
import type { JSONObject } from "../../systems/scene/file/SceneFile.ts";
import type { ActorComponent } from "../../actor/ActorComponent.ts";
import {
  Behavior,
  type BehaviorOptions
} from "./Behavior.ts";
import { getBehaviorMetadata } from "./decorators/BehaviorMetadata.ts";
import { isEditorPreview } from "./decorators/EditorPreview.ts";
import {
  isAssetPropertyType,
  isScriptPropertySlot,
  parseScenePropertyValue,
  scriptPropertySlot,
  serializeScenePropertyValue,
  type AssetPropertyType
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

export type ScriptAssetTypes = Readonly<Record<AssetPropertyType, AssetType<unknown>>>;

export interface ScriptDefinitionOptions {
  /**
   * Asset type each asset property type loads, such as `SoundAssetType` for
   * `Sound`. Without it, asset properties stay `null`.
   * @default {}
   */
  assetTypes?: ScriptAssetTypes;
}

// CONSTANTS
export const SCRIPT_MODULE_ASSET = new AssetType<ScriptModule>("script");

const kPreviewHooks = ["awake", "start", "update", "fixedUpdate"] as const;
const kPreviewBehaviors = new WeakMap<BehaviorConstructor, BehaviorConstructor>();

export class ScriptDefinition implements ComponentDefinition<
  ScriptData,
  Behavior<any>,
  ScriptAssets
> {
  readonly type = "Script";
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
      properties: this.#properties(behavior, data, context.assets)
    });
  }

  createPreview(
    actor: Actor<any>,
    data: ScriptData,
    module: ScriptModule,
    assets: Pick<ComponentAssets, "resolveSlot">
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
        properties: this.#properties(behavior, data, assets),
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
    const declared = getBehaviorMetadata(
      Object.getPrototypeOf(component)
    )?.properties ?? [];
    const properties: JSONObject = {};
    for (const [name, { type }] of declared) {
      if (typeof name !== "string") {
        continue;
      }

      const value = serializeScenePropertyValue(type, Reflect.get(component, name));
      if (value !== undefined) {
        properties[name] = value;
      }
    }

    return {
      behavior: this.#names.get(component.constructor) ?? "",
      properties
    };
  }

  #properties(
    behavior: BehaviorConstructor,
    data: ScriptData,
    assets: Pick<ComponentAssets, "resolveSlot">
  ): Record<string, unknown> {
    const declared = getBehaviorMetadata(
      behavior.prototype
    )?.properties ?? [];
    const properties: Record<string, unknown> = Object.create(null);

    for (const [name, { type }] of declared) {
      if (typeof name !== "string") {
        continue;
      }

      const assetType = isAssetPropertyType(type) ?
        this.#assetTypes[type] :
        undefined;
      if (assetType !== undefined) {
        properties[name] = assets.resolveSlot(scriptPropertySlot(name), assetType);
      }
      else if (Object.hasOwn(data.properties, name)) {
        const value = parseScenePropertyValue(type, data.properties[name]);
        if (value !== undefined) {
          properties[name] = value;
        }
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
