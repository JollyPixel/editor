// Import Internal Dependencies
import {
  Actor,
  ActorComponent,
  type RefTarget
} from "../../../actor/index.ts";
import { lifecycleOf } from "../../../actor/ActorComponent.ts";
import type { ActorRegistry } from "../../../systems/scene/ActorRegistry.ts";
import { SceneReference } from "../../../systems/scene/file/definitions/ComponentBindings.ts";
import type { ComponentIds } from "../../../systems/scene/file/definitions/ComponentDefinition.ts";
import type { SceneBindingFile } from "../../../systems/scene/file/SceneFile.ts";
import type { ComponentClass } from "../../types.ts";
import type {
  BehaviorProperty,
  PropertyBindings,
  PropertySources
} from "./BehaviorProperty.ts";

export type ReferencePropertyType = "Actor" | ComponentClass | (() => ComponentClass);

export class ReferenceProperty implements BehaviorProperty {
  static isType(
    type: unknown
  ): type is ReferencePropertyType {
    return type === "Actor" || typeof type === "function";
  }

  readonly #type: ReferencePropertyType;

  constructor(
    type: ReferencePropertyType
  ) {
    this.#type = type;
  }

  read(
    { slot, stored, bindings }: PropertySources
  ): unknown {
    return bindings.reference(slot) ?? stored;
  }

  resolve(
    value: unknown,
    actors: Pick<ActorRegistry<any>, "find">
  ): RefTarget | null {
    if (value instanceof SceneReference) {
      return this.#accept(value.resolve());
    }

    return this.#accept(typeof value === "string" ? actors.find(value) : value);
  }

  captureBinding(
    value: unknown,
    ids: ComponentIds
  ): SceneBindingFile | null {
    const target = this.#accept(value);
    if (target === null) {
      return null;
    }
    if (target instanceof Actor) {
      return { actor: target.persistentId };
    }

    const id = ids(target);

    return id === null ? null : { component: id };
  }

  relink(
    value: unknown,
    slot: string,
    bindings: PropertyBindings
  ): RefTarget | null {
    return this.#accept(value) ??
      this.#accept(bindings.reference(slot)?.resolve());
  }

  #accept(
    target: unknown
  ): RefTarget | null {
    if (!(target instanceof this.#targetClass())) {
      return null;
    }
    const live = (target instanceof Actor ? target : lifecycleOf(target)).live;

    return live ? target : null;
  }

  #targetClass(): typeof Actor<any> | ComponentClass {
    if (this.#type === "Actor") {
      return Actor;
    }

    return isComponentClass(this.#type) ? this.#type : this.#type();
  }
}

function isComponentClass(
  type: ComponentClass | (() => ComponentClass)
): type is ComponentClass {
  return type === ActorComponent || type.prototype instanceof ActorComponent;
}
