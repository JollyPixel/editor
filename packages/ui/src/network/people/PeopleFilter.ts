// Import Internal Dependencies
import type { PresencePeer } from "../../peer/PresencePeer.ts";
import { listenUntil } from "../follow/listenUntil.ts";

export type ShownPeople = "everyone" | "members" | "nobody";

export class PeopleFilter {
  static readonly page = new PeopleFilter();

  #shown: ShownPeople = "everyone";
  #listeners = new Set<() => void>();

  get shown(): ShownPeople {
    return this.#shown;
  }

  set shown(
    value: ShownPeople
  ) {
    if (value === this.#shown) {
      return;
    }

    this.#shown = value;
    for (const listener of [...this.#listeners]) {
      listener();
    }
  }

  shows(
    peer: Pick<PresencePeer, "self" | "visitor">
  ): boolean {
    return peer.self === true ||
      this.#shown === "everyone" ||
      (this.#shown === "members" && peer.visitor !== true);
  }

  watch(
    listener: () => void,
    signal: AbortSignal
  ): void {
    listenUntil(this.#listeners, listener, signal);
  }
}
