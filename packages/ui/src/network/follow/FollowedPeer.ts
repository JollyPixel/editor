// Import Third-party Dependencies
import type {
  Room,
  RoomPeerPresenceEvent
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { toPresencePeer } from "../peerProfile.ts";
import { personKey } from "../personKey.ts";
import { listenUntil } from "./listenUntil.ts";
import { PeerFollow } from "./PeerFollow.ts";

export type FollowedPeerListener = (clientId: string | null) => void;

export interface FollowedPeerOptions {
  /**
   * @default PeerFollow.page
   */
  follow?: PeerFollow;
  publishing?: string;
}

export class FollowedPeer {
  #room: Room;
  #publishing: string | null;
  #personId: string | null = null;
  #clientId: string | null = null;
  #listeners = new Set<FollowedPeerListener>();
  #following = new AbortController();

  constructor(
    room: Room,
    options: FollowedPeerOptions = {}
  ) {
    const { follow = PeerFollow.page, publishing = null } = options;
    this.#room = room;
    this.#publishing = publishing;
    room.on("sync", this.#resolve);
    room.on("peer-joined", this.#resolve);
    room.on("peer-left", this.#resolve);
    room.on("peer-presence", this.#onPeerPresence);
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
    this.#room.off("peer-presence", this.#onPeerPresence);
  }

  #connections(): string[] {
    const personId = this.#personId;
    if (personId === null) {
      return [];
    }

    return [...this.#room.peers.values()]
      .filter(
        (member) => member.clientId !== this.#room.clientId &&
          personKey(toPresencePeer(member)) === personId
      )
      .map((member) => member.clientId);
  }

  #publishes(
    clientId: string
  ): boolean {
    const key = this.#publishing;
    const value = key === null ?
      undefined :
      this.#room.peers.get(clientId)?.presence[key];

    return value !== undefined && value !== null;
  }

  readonly #onPeerPresence = (
    event: RoomPeerPresenceEvent
  ): void => {
    const key = this.#publishing;
    if (this.#personId === null || key === null || !(key in event.patch)) {
      return;
    }

    const followed = event.clientId === this.#clientId;
    if (this.#publishes(event.clientId) !== followed) {
      this.#resolve();
    }
  };

  readonly #resolve = (): void => {
    const connections = this.#connections();
    const held = this.#clientId !== null && connections.includes(this.#clientId) ?
      this.#clientId :
      connections.at(0);
    const clientId = connections.find(
      (candidate) => this.#publishes(candidate)
    ) ?? held ?? null;
    if (clientId === this.#clientId) {
      return;
    }

    this.#clientId = clientId;
    for (const listener of [...this.#listeners]) {
      listener(clientId);
    }
  };
}
