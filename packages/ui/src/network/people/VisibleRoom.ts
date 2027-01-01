// Import Third-party Dependencies
import type {
  Peer,
  PeerMetadata,
  Right,
  Room,
  RoomEventMap,
  RoomPeerEvent,
  RoomPeerPresenceEvent,
  RoomPeerProfileEvent,
  RoomRights
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { PeopleFilter } from "./PeopleFilter.ts";

type PeerEvents = Pick<
  RoomEventMap,
  "sync" | "peer-joined" | "peer-left" | "peer-presence" | "peer-profile"
>;

type PeerListeners = {
  [TEvent in keyof PeerEvents]: Set<PeerEvents[TEvent]>;
};

type RoomListeners<TServerMessage> = {
  [TEvent in keyof RoomEventMap<TServerMessage>]?: Set<
    RoomEventMap<TServerMessage>[TEvent]
  >;
};

export class VisibleRoom<
  TClientMessage = unknown,
  TServerMessage = unknown
> implements Room<TClientMessage, TServerMessage>, Disposable {
  #room: Room<TClientMessage, TServerMessage>;
  #filter: PeopleFilter;
  #visible: Set<string>;
  #listeners: PeerListeners = {
    sync: new Set(),
    "peer-joined": new Set(),
    "peer-left": new Set(),
    "peer-presence": new Set(),
    "peer-profile": new Set()
  };
  #watching = new AbortController();

  constructor(
    room: Room<TClientMessage, TServerMessage>,
    filter = PeopleFilter.page
  ) {
    this.#room = room;
    this.#filter = filter;
    this.#visible = new Set(this.peers.keys());
    room.on("sync", this.#sync);
    room.on("peer-joined", this.#onPeerJoined);
    room.on("peer-left", this.#onPeerLeft);
    room.on("peer-presence", this.#onPeerPresence);
    room.on("peer-profile", this.#onPeerProfile);
    filter.watch(this.#sync, this.#watching.signal);
  }

  get id(): string {
    return this.#room.id;
  }

  get clientId(): string | null {
    return this.#room.clientId;
  }

  get peers(): ReadonlyMap<string, Peer> {
    return new Map(
      [...this.#room.peers].filter(([, peer]) => this.#filter.shows({
        visitor: peer.profile.visitor === true
      }))
    );
  }

  get profile(): PeerMetadata {
    return this.#room.profile;
  }

  get role(): string {
    return this.#room.role;
  }

  get rights(): RoomRights {
    return this.#room.rights;
  }

  can(
    event: string
  ): Right {
    return this.#room.can(event);
  }

  join(): void {
    this.#room.join();
  }

  send(
    payload: TClientMessage
  ): void {
    this.#room.send(payload);
  }

  updatePresence(
    patch: PeerMetadata
  ): void {
    this.#room.updatePresence(patch);
  }

  resync(): void {
    this.#room.resync();
  }

  resumeWith(
    source: (() => unknown) | null
  ): void {
    this.#room.resumeWith(source);
  }

  leave(): void {
    this.#room.leave();
  }

  on<TEvent extends keyof RoomEventMap<TServerMessage>>(
    type: TEvent,
    listener: RoomEventMap<TServerMessage>[TEvent]
  ): void {
    const listeners = this.#filtered(type);
    if (listeners === undefined) {
      this.#room.on(type, listener);
    }
    else {
      listeners.add(listener);
    }
  }

  off<TEvent extends keyof RoomEventMap<TServerMessage>>(
    type: TEvent,
    listener: RoomEventMap<TServerMessage>[TEvent]
  ): void {
    const listeners = this.#filtered(type);
    if (listeners === undefined) {
      this.#room.off(type, listener);
    }
    else {
      listeners.delete(listener);
    }
  }

  dispose(): void {
    this.#watching.abort();
    this.#room.off("sync", this.#sync);
    this.#room.off("peer-joined", this.#onPeerJoined);
    this.#room.off("peer-left", this.#onPeerLeft);
    this.#room.off("peer-presence", this.#onPeerPresence);
    this.#room.off("peer-profile", this.#onPeerProfile);
  }

  [Symbol.dispose](): void {
    this.dispose();
  }

  #filtered<TEvent extends keyof RoomEventMap<TServerMessage>>(
    type: TEvent
  ): RoomListeners<TServerMessage>[TEvent] {
    const listeners: RoomListeners<TServerMessage> = this.#listeners;

    return listeners[type];
  }

  #tells(
    clientId: string
  ): boolean {
    return clientId === this.#room.clientId || this.#visible.has(clientId);
  }

  readonly #sync = (): void => {
    const clientIds = [...this.peers.keys()];
    this.#visible = new Set(clientIds);
    for (const listener of [...this.#listeners.sync]) {
      listener({
        self: this.#room.clientId ?? "",
        clientIds
      });
    }
  };

  readonly #onPeerJoined = (
    event: RoomPeerEvent
  ): void => {
    if (!this.peers.has(event.clientId)) {
      return;
    }

    this.#visible.add(event.clientId);
    for (const listener of [...this.#listeners["peer-joined"]]) {
      listener(event);
    }
  };

  readonly #onPeerLeft = (
    event: RoomPeerEvent
  ): void => {
    if (!this.#visible.delete(event.clientId)) {
      return;
    }

    for (const listener of [...this.#listeners["peer-left"]]) {
      listener(event);
    }
  };

  readonly #onPeerPresence = (
    event: RoomPeerPresenceEvent
  ): void => {
    if (this.#tells(event.clientId)) {
      for (const listener of [...this.#listeners["peer-presence"]]) {
        listener(event);
      }
    }
  };

  readonly #onPeerProfile = (
    event: RoomPeerProfileEvent
  ): void => {
    if (this.#tells(event.clientId)) {
      for (const listener of [...this.#listeners["peer-profile"]]) {
        listener(event);
      }
    }
  };
}
