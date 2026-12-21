// Import Third-party Dependencies
import type { PresencePeer } from "@jolly-pixel/ui";
import { personKey } from "@jolly-pixel/ui/network";

// CONSTANTS
const kPatienceMs = 30_000;

export class AwaitedPerson {
  #personId: string | null = null;
  #until = 0;
  #now: () => number;

  constructor(
    now: () => number = () => performance.now()
  ) {
    this.#now = now;
  }

  await(
    personId: string
  ): void {
    this.#personId = personId;
    this.#until = this.#now() + kPatienceMs;
  }

  arrival(
    peers: Iterable<PresencePeer>
  ): PresencePeer | null {
    const personId = this.#personId;
    if (personId === null) {
      return null;
    }
    if (this.#now() > this.#until) {
      this.#personId = null;

      return null;
    }

    for (const peer of peers) {
      if (!peer.self && personKey(peer) === personId) {
        this.#personId = null;

        return peer;
      }
    }

    return null;
  }
}
