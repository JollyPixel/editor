// Import Third-party Dependencies
import type { Room } from "@jolly-pixel/network/client";
import {
  personKey,
  toPresencePeer
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { listenUntil } from "./listenUntil.ts";
import { PeerFollow } from "./PeerFollow.ts";

export type FollowedPeerListener = (clientId: string | null) => void;

export class FollowedPeer {
  #room: Room;
  #personId: string | null = null;
  #clientId: string | null = null;
  #listeners = new Set<FollowedPeerListener>();
  #following = new AbortController();

  constructor(
    room: Room,
    follow: PeerFollow = PeerFollow.page
  ) {
    this.#room = room;
    room.on("sync", this.#resolve);
    room.on("peer-joined", this.#resolve);
    room.on("peer-left", this.#resolve);
    follow.watch((personId) => {
      this.#personId = personId;
      this.#resolve();
    }, this.#following.signal);
  }

  get clientId(): string | null {
    return this.#clientId;
  }

  watch(
    listener: FollowedPeerListener,
    signal: AbortSignal
  ): void {
    if (listenUntil(this.#listeners, listener, signal)) {
      listener(this.#clientId);
    }
  }

  dispose(): void {
    this.#following.abort();
    this.#listeners.clear();
    this.#room.off("sync", this.#resolve);
    this.#room.off("peer-joined", this.#resolve);
    this.#room.off("peer-left", this.#resolve);
  }

  readonly #resolve = (): void => {
    const personId = this.#personId;
    const followed = personId === null ?
      undefined :
      [...this.#room.peers.values()].find(
        (member) => member.clientId !== this.#room.clientId &&
          personKey(toPresencePeer(member)) === personId
      );
    const clientId = followed?.clientId ?? null;
    if (clientId === this.#clientId) {
      return;
    }

    this.#clientId = clientId;
    for (const listener of [...this.#listeners]) {
      listener(clientId);
    }
  };
}
