// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type {
  Room,
  RoomEventMap,
  RoomRejectionEvent
} from "../client/Room.ts";
import type {
  Peer,
  PeerMetadata,
  Right,
  RoomRights
} from "../protocol/types.ts";

export interface FakeRoomOptions {
  id?: string;
  clientId?: string | null;
  role?: string;
  profile?: PeerMetadata;
  rights?: RoomRights;
  right?: Right;
}

export type FakePeerOptions = Partial<Omit<Peer, "clientId">>;

export type FakeDenialOptions = Partial<Omit<RoomRejectionEvent, "event">>;

export function fakePeer(
  clientId: string,
  options: FakePeerOptions = {}
): Peer {
  return {
    clientId,
    role: options.role ?? "default",
    profile: options.profile ?? {
      username: clientId,
      peerId: clientId
    },
    presence: options.presence ?? {}
  };
}

export class FakeRoom<
  TClientMessage = unknown,
  TServerMessage = unknown
> extends Emitter<RoomEventMap<TServerMessage>>
  implements Room<TClientMessage, TServerMessage> {
  readonly id: string;
  readonly role: string;
  readonly peers = new Map<string, Peer>();
  readonly sent: TClientMessage[] = [];
  readonly presencePatches: PeerMetadata[] = [];
  clientId: string | null;
  profile: PeerMetadata;
  rights: RoomRights;
  right: Right;
  presence: PeerMetadata = {};
  joins = 0;
  leaves = 0;
  resyncs = 0;

  constructor(
    options: FakeRoomOptions = {}
  ) {
    super();
    this.id = options.id ?? "fake";
    this.clientId = options.clientId === undefined ? "local" : options.clientId;
    this.role = options.role ?? "default";
    this.profile = options.profile ?? {};
    this.rights = options.rights ?? {};
    this.right = options.right ?? "write";
  }

  can(
    event: string
  ): Right {
    return this.rights[event] ?? this.right;
  }

  join(): void {
    this.joins++;
  }

  send(
    payload: TClientMessage
  ): void {
    this.sent.push(payload);
  }

  updatePresence(
    patch: PeerMetadata
  ): void {
    const wire: PeerMetadata = JSON.parse(JSON.stringify(patch));
    this.presencePatches.push(wire);
    this.presence = {
      ...this.presence,
      ...wire
    };
  }

  resync(): void {
    this.resyncs++;
  }

  resumeWith(): void {
    return void 0;
  }

  leave(): void {
    this.leaves++;
  }

  asPeer(): Peer {
    return {
      clientId: this.clientId ?? "local",
      role: this.role,
      profile: this.profile,
      presence: this.presence
    };
  }

  receive(
    message: TServerMessage
  ): void {
    this.emit("message", message);
  }

  admit(
    rights?: RoomRights | Right
  ): void {
    this.clientId ??= "local";
    this.#replaceRights(rights);
    this.emit("sync", {
      self: this.clientId,
      clientIds: [...this.peers.keys()]
    });
  }

  changeRights(
    rights: RoomRights | Right
  ): void {
    this.#replaceRights(rights);
  }

  deny(
    event: string,
    options: FakeDenialOptions = {}
  ): void {
    this.emit("denied", {
      reason: "denied",
      ...options,
      event
    });
  }

  seedPeer(
    clientId: string,
    options: FakePeerOptions = {}
  ): void {
    this.peers.set(clientId, fakePeer(clientId, options));
  }

  addPeer(
    clientId: string,
    options: FakePeerOptions = {}
  ): void {
    this.seedPeer(clientId, options);
    this.emit("peer-joined", { clientId });
  }

  removePeer(
    clientId: string
  ): void {
    this.peers.delete(clientId);
    this.emit("peer-left", { clientId });
  }

  patchPeerPresence(
    clientId: string,
    patch: PeerMetadata
  ): void {
    this.#patchPeer("peer-presence", clientId, patch);
  }

  patchPeerProfile(
    clientId: string,
    patch: PeerMetadata
  ): void {
    this.#patchPeer("peer-profile", clientId, patch);
  }

  #replaceRights(
    rights: RoomRights | Right | undefined
  ): void {
    if (typeof rights === "string") {
      this.rights = {};
      this.right = rights;
    }
    else if (rights !== undefined) {
      this.rights = rights;
    }
    this.emit("rights");
  }

  #patchPeer(
    kind: "peer-presence" | "peer-profile",
    clientId: string,
    patch: PeerMetadata
  ): void {
    const field = kind === "peer-presence" ? "presence" : "profile";
    const peer = this.peers.get(clientId);
    if (peer !== undefined) {
      this.peers.set(clientId, {
        ...peer,
        [field]: {
          ...peer[field],
          ...patch
        }
      });
    }
    else if (clientId === this.clientId) {
      this[field] = {
        ...this[field],
        ...patch
      };
    }
    else {
      return;
    }

    this.emit(kind, {
      clientId,
      patch
    });
  }
}
