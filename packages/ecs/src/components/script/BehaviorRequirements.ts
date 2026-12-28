// Import Internal Dependencies
import type { Actor } from "../../actor/Actor.ts";
import type { ActorComponent } from "../../actor/ActorComponent.ts";
import type { ComponentClass } from "../types.ts";

export interface BehaviorRequirementsOptions {
  types: Iterable<ComponentClass>;
  onChange: (type: ComponentClass) => void;
  onMissing: (type: ComponentClass) => void;
}

export class BehaviorRequirements {
  #actor: Actor<any>;
  #options: BehaviorRequirementsOptions;
  #components: Map<ComponentClass, ActorComponent<any> | null>;
  #revision = -1;
  #met = false;
  #checked = false;

  constructor(
    actor: Actor<any>,
    options: BehaviorRequirementsOptions
  ) {
    this.#actor = actor;
    this.#options = options;
    this.#components = this.#find();
  }

  meet(): boolean {
    const { revision } = this.#actor.world.sceneManager.actors;
    if (this.#revision !== revision) {
      this.#revision = revision;
      this.#met = this.#check();
    }

    return this.#met;
  }

  #check(): boolean {
    const firstCheck = !this.#checked;
    this.#checked = true;

    const found = this.#find();
    const missing = [...found.keys()].filter((type) => found.get(type) === null);
    if (missing.length > 0) {
      for (const type of firstCheck ? missing : []) {
        this.#options.onMissing(type);
      }

      return false;
    }

    const previous = this.#components;
    this.#components = found;
    for (const [type, component] of found) {
      if (previous.get(type) !== component) {
        this.#options.onChange(type);
      }
    }

    return true;
  }

  #find(): Map<ComponentClass, ActorComponent<any> | null> {
    return new Map(Array.from(
      this.#options.types,
      (type) => [type, this.#actor.components.find(type)]
    ));
  }
}
