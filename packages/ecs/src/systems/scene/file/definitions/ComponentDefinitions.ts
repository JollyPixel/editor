// Import Third-party Dependencies
import {
  AssetReference,
  type AssetReferenceData,
  type AssetType
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { Actor } from "../../../../actor/Actor.ts";
import type { LoadableAssets } from "../../Scene.ts";
import {
  type ActorComponent,
  lifecycleOf
} from "../../../../actor/ActorComponent.ts";
import {
  type ComponentAssetResolver,
  type ComponentDefinition,
  type SceneMode,
  ComponentAssets
} from "./ComponentDefinition.ts";
import type { ComponentAnchors } from "./ComponentAnchors.ts";
import {
  ComponentBindings,
  type SceneLookup
} from "./ComponentBindings.ts";
import type {
  JSONObject,
  SceneComponentFile,
  SceneFile
} from "../SceneFile.ts";

export type AnyComponentDefinition = ComponentDefinition<any, any, any>;

function filledSlot(
  slot: string,
  data: AssetReferenceData,
  type: AssetType<unknown>
): FilledSlot {
  return {
    slot,
    data,
    reference: data.kind === type.kind.value ?
      AssetReference.parse(data, type) :
      null
  };
}

function replaceFilled<TReference>(
  stored: Readonly<Record<string, TReference | null>> = {},
  captured: Readonly<Record<string, TReference | null>> = {}
): Record<string, TReference | null> {
  const filled: Record<string, TReference | null> = structuredClone({ ...stored });
  for (const [slot, reference] of Object.entries(captured)) {
    if (reference === null) {
      delete filled[slot];
    }
    else {
      filled[slot] = reference;
    }
  }

  return filled;
}

export interface MissingComponentAsset {
  readonly slot: string;
  readonly reference: AssetReferenceData;
}

interface FilledSlot {
  readonly slot: string;
  readonly data: AssetReferenceData;
  readonly reference: AssetReference<unknown> | null;
}

export interface ComponentBuildOptions {
  readonly mode: SceneMode;
  readonly preview: boolean;
  readonly resolver: ComponentAssetResolver;
  readonly scene: SceneLookup;
}

export class ComponentDefinitions {
  #definitions = new Map<string, AnyComponentDefinition>();
  #built = new WeakMap<ActorComponent<any>, SceneComponentFile>();

  register(
    ...definitions: AnyComponentDefinition[]
  ): this {
    for (const definition of definitions) {
      if (this.#definitions.has(definition.type)) {
        throw new Error(
          `Component type "${definition.type}" is already registered.`
        );
      }
      this.#definitions.set(definition.type, definition);
    }

    return this;
  }

  find(
    type: string
  ): AnyComponentDefinition | null {
    return this.#definitions.get(type) ?? null;
  }

  create(
    actor: Actor<any>,
    entry: SceneComponentFile,
    options: ComponentBuildOptions
  ): ActorComponent<any> | null {
    const definition = this.#definitions.get(
      entry.type
    );
    if (definition === undefined) {
      return null;
    }

    const component: ActorComponent<any> | null = definition.create(
      actor,
      definition.parse(entry.data),
      {
        mode: options.mode,
        preview: options.preview,
        assets: new ComponentAssets(
          definition.assets ?? {},
          entry.assets,
          options.resolver
        ),
        bindings: new ComponentBindings(entry.bindings, options.scene)
      }
    );
    if (component !== null) {
      this.#built.set(component, entry);
    }

    return component;
  }

  apply(
    component: ActorComponent<any>,
    type: string,
    data: Readonly<JSONObject>
  ): boolean {
    const definition = this.#definitions.get(type);
    if (
      definition?.apply === undefined ||
      definition.apply(component, definition.parse(data)) === false
    ) {
      return false;
    }

    const built = this.#built.get(component);
    if (built !== undefined) {
      this.#built.set(component, {
        ...built,
        data: { ...data }
      });
    }

    return true;
  }

  relink(
    component: ActorComponent<any>,
    entry: Readonly<SceneComponentFile>,
    scene: SceneLookup
  ): void {
    this.#definitions.get(entry.type)?.relink?.(
      component,
      new ComponentBindings(entry.bindings, scene)
    );
  }

  fileId(
    component: ActorComponent<any>
  ): string {
    return this.#built.get(component)?.id ?? component.persistentId;
  }

  method(
    component: ActorComponent<any>,
    name: string
  ): (() => void) | null {
    const built = this.#built.get(component);
    const methods = built === undefined ?
      undefined :
      this.#definitions.get(built.type)?.methods;

    return methods !== undefined && Object.hasOwn(methods, name) ?
      () => methods[name](component) :
      null;
  }

  anchors(
    component: ActorComponent<any>
  ): ComponentAnchors | null {
    const built = this.#built.get(component);
    if (built === undefined) {
      return null;
    }

    return this.#definitions.get(
      built.type
    )?.anchors?.(component) ?? null;
  }

  capture(
    component: ActorComponent<any>
  ): SceneComponentFile | null {
    const stored = this.#built.get(component) ?? this.#ownedEntry(component);
    if (stored === null) {
      return null;
    }

    const definition = this.#definitions.get(stored.type);
    const captured = definition?.captureReferences?.(
      component,
      (target) => this.#savedId(target),
      stored
    );
    const bindings = replaceFilled(stored.bindings, captured?.bindings);

    return {
      id: stored.id,
      type: stored.type,
      data: definition?.capture?.(component, stored.data) ?? stored.data,
      assets: replaceFilled(stored.assets, captured?.assets),
      ...stored.connections === undefined ? {} : {
        connections: structuredClone(stored.connections)
      },
      ...Object.keys(bindings).length === 0 ? {} : { bindings }
    };
  }

  #ownedEntry(
    component: ActorComponent<any>
  ): SceneComponentFile | null {
    const owner = this.#owner(component);

    return owner === undefined ? null : {
      id: component.persistentId,
      type: owner.type,
      data: {},
      assets: {}
    };
  }

  #owner(
    component: ActorComponent<any>
  ): AnyComponentDefinition | undefined {
    return [...this.#definitions.values()].find(
      (definition) => definition.capture !== undefined && definition.owns?.(component)
    );
  }

  #savedId(
    component: ActorComponent<any>
  ): string | null {
    const saved = lifecycleOf(component).live &&
      (this.#built.has(component) || this.#owner(component) !== undefined);

    return saved ? this.fileId(component) : null;
  }

  * assets(
    file: Readonly<Pick<SceneFile, "actors">>
  ): IterableIterator<AssetReference<unknown>> {
    for (const actor of file.actors) {
      for (const entry of actor.components) {
        for (const { reference } of this.#slots(entry)) {
          if (reference !== null) {
            yield reference;
          }
        }
      }
    }
  }

  missingAsset(
    entry: Readonly<Pick<SceneComponentFile, "type" | "assets">>,
    loadable: LoadableAssets
  ): MissingComponentAsset | null {
    for (const { slot, data, reference } of this.#slots(entry)) {
      if (reference === null || !loadable.canLoad(reference)) {
        return {
          slot,
          reference: data
        };
      }
    }

    return null;
  }

  * #slots(
    entry: Readonly<Pick<SceneComponentFile, "type" | "assets">>
  ): IterableIterator<FilledSlot> {
    const definition = this.#definitions.get(entry.type);
    const slots = definition?.assets ?? {};
    for (const [slot, type] of Object.entries(slots)) {
      const data = entry.assets[slot] ?? null;
      if (data !== null) {
        yield filledSlot(slot, data, type);
      }
    }
    if (definition?.slotType === undefined) {
      return;
    }

    for (const [slot, data] of Object.entries(entry.assets)) {
      const type = data === null || Object.hasOwn(slots, slot) ?
        null :
        definition.slotType(slot, data);
      if (data !== null && type !== null) {
        yield filledSlot(slot, data, type);
      }
    }
  }
}
