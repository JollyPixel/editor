// Import Internal Dependencies
import type { Actor } from "../../actor/index.ts";

export class ActorNames<TContext> {
  #actors = new Map<string, Set<Actor<TContext>>>();

  find(
    name: string
  ): Actor<TContext>[] {
    return [...this.#actors.get(name) ?? []];
  }

  add(
    name: string,
    actor: Actor<TContext>
  ): void {
    const named = this.#actors.get(name);
    if (named === undefined) {
      this.#actors.set(name, new Set([actor]));
    }
    else {
      named.add(actor);
    }
  }

  delete(
    name: string,
    actor: Actor<TContext>
  ): void {
    const named = this.#actors.get(name);
    named?.delete(actor);
    if (named?.size === 0) {
      this.#actors.delete(name);
    }
  }
}
