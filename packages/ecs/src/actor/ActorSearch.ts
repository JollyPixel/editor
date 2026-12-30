// Import Internal Dependencies
import {
  compileWildcard,
  isExactName,
  type NameMatcher
} from "../utils/glob.ts";
import type { Actor } from "./Actor.ts";
import type { ActorComponent } from "./ActorComponent.ts";
import type { ActorSearchScope } from "./LiveRef.ts";
import type { ComponentClass } from "../components/types.ts";

export class ActorSearch<TContext> implements Iterable<Actor<TContext>> {
  #origin: Actor<TContext>;
  #scope: ActorSearchScope | "self";
  #pattern: string;
  #matches: NameMatcher;
  #exact: boolean;

  constructor(
    origin: Actor<TContext>,
    scope: ActorSearchScope | "self",
    pattern = "*"
  ) {
    this.#origin = origin;
    this.#scope = scope;
    this.#pattern = pattern;
    this.#matches = compileWildcard(pattern);
    this.#exact = isExactName(pattern);
  }

  first(): Actor<TContext> | null {
    return this[Symbol.iterator]().next().value ?? null;
  }

  findComponent<T extends ActorComponent<any>>(
    type: string | ComponentClass<T>
  ): T | null {
    for (const actor of this) {
      const component = actor.components.find(type);
      if (component !== null) {
        return component;
      }
    }

    return null;
  }

  * [Symbol.iterator](): IterableIterator<Actor<TContext>> {
    switch (this.#scope) {
      case "self":
        if (!this.#origin.pendingForDestruction) {
          yield this.#origin;
        }
        break;
      case "ancestors":
        yield* this.#liveAncestors();
        break;
      case "descendants":
      case "scene":
        yield* this.#exact ? this.#named() : this.#walk();
        break;
    }
  }

  * #liveAncestors(): IterableIterator<Actor<TContext>> {
    let ancestor = this.#origin.parent;
    while (ancestor !== null) {
      if (!ancestor.pendingForDestruction && this.#matches(ancestor.name)) {
        yield ancestor;
      }
      ancestor = ancestor.parent;
    }
  }

  #walk(): IterableIterator<Actor<TContext>> {
    const root = this.#scope === "scene" ?
      this.#origin.world.sceneManager.tree :
      this.#origin;

    return root.findActors(this.#pattern);
  }

  #named(): Iterable<Actor<TContext>> {
    const { actors } = this.#origin.world.sceneManager;
    const named = actors.named(this.#pattern).filter(
      (actor) => !actor.pendingForDestruction &&
        (this.#scope === "scene" || this.#origin.hasDescendant(actor))
    );

    return named.length > 1 ? this.#walk() : named;
  }
}
