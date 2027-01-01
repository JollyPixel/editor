// Import Third-party Dependencies
import type { PresencePeer } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { Whereabouts } from "./Whereabouts.ts";

export class People {
  readonly localId: string;
  #whereabouts: ReadonlyMap<string, Whereabouts>;

  constructor(
    localId: string,
    others: Iterable<Whereabouts> = []
  ) {
    this.localId = localId;
    this.#whereabouts = new Map(Array.from(
      others,
      (whereabouts) => [whereabouts.personId, whereabouts]
    ));
  }

  whereabouts(
    personId: string
  ): Whereabouts | null {
    return this.#whereabouts.get(personId) ?? null;
  }

  trail(
    personId: string
  ): Whereabouts[] {
    const trail: Whereabouts[] = [];
    const seen = new Set([this.localId]);
    let next: string | null = personId;
    while (next !== null && !seen.has(next)) {
      seen.add(next);
      const whereabouts = this.#whereabouts.get(next);
      if (whereabouts === undefined) {
        break;
      }
      trail.push(whereabouts);
      next = whereabouts.watching;
    }

    return trail;
  }

  watchesLocal(
    personId: string
  ): boolean {
    return this.trail(personId).at(-1)?.watching === this.localId;
  }

  visitors(): PresencePeer[] {
    return Array.from(this.#whereabouts.values(), ({ peer }) => peer)
      .filter((peer) => peer.visitor === true);
  }

  watchers(): PresencePeer[] {
    return [...this.#whereabouts.values()]
      .filter(({ personId }) => this.watchesLocal(personId))
      .map(({ peer }) => peer);
  }
}
