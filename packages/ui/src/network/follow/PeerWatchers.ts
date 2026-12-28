// Import Third-party Dependencies
import {
  PresenceChannel,
  decodeString,
  type Room
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import type { FollowedPeer } from "./FollowedPeer.ts";
import { listenUntil } from "./listenUntil.ts";

// CONSTANTS
const kPresenceKey = "watching";

export type PeerWatchersListener = () => void;

export class PeerWatchers {
  #room: Room;
  #channel: PresenceChannel<string>;
  #listeners = new Set<PeerWatchersListener>();
  #watching = new AbortController();

  constructor(
    room: Room,
    followed: FollowedPeer
  ) {
    this.#room = room;
    this.#channel = new PresenceChannel(room, {
      key: kPresenceKey,
      decode: decodeString
    });
    this.#channel.on("change", this.#notify);
    followed.watch((clientId) => {
      if (clientId !== null) {
        this.#channel.publish(clientId);
      }
      else if (this.#channel.published !== undefined) {
        this.#channel.withdraw();
      }
    }, this.#watching.signal);
  }

  get watched(): boolean {
    const { clientId } = this.#room;

    return clientId !== null &&
      [...this.#channel.values.values()].includes(clientId);
  }

  byWatched(): Map<string, string[]> {
    const watchers = new Map<string, string[]>();
    for (const [watcherId, watchedId] of this.#channel.values) {
      watchers.set(watchedId, [...watchers.get(watchedId) ?? [], watcherId]);
    }

    return watchers;
  }

  watch(
    listener: PeerWatchersListener,
    signal: AbortSignal
  ): void {
    if (listenUntil(this.#listeners, listener, signal)) {
      listener();
    }
  }

  dispose(): void {
    this.#watching.abort();
    this.#listeners.clear();
    this.#channel.off("change", this.#notify);
    if (this.#channel.published !== undefined) {
      this.#channel.withdraw();
    }
    this.#channel.destroy();
  }

  readonly #notify = (): void => {
    for (const listener of [...this.#listeners]) {
      listener();
    }
  };
}
