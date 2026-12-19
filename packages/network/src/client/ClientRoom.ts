// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  DEFAULT_ROLE,
  JOIN_EVENT
} from "../protocol/constants.ts";
import {
  unknownEnvelopeKind,
  type ClientEnvelope,
  type ServerEnvelope
} from "../protocol/envelope/Envelope.ts";
import type { RoomMessageParser } from "../protocol/message/MessageParser.ts";
import type {
  Peer,
  PeerMetadata,
  Right,
  RoomRights
} from "../protocol/types.ts";
import type {
  Room,
  RoomEventMap
} from "./Room.ts";

// CONSTANTS
const kNoRights: RoomRights = Object.freeze({});
const kMaxListenersPerEvent = 32;

type ClientRoomState = "idle" | "joined" | "left";

type ServerEnvelopeOf<TKind extends ServerEnvelope["kind"]> = Extract<
  ServerEnvelope,
  { kind: TKind; }
>;

export interface ClientRoomOptions<TServerMessage> {
  id: string;
  profile: PeerMetadata;
  parser: RoomMessageParser<TServerMessage> | undefined;
  send: (
    envelope: ClientEnvelope
  ) => void;
  onLeave: () => void;
}

function toPeer(
  source: Peer
): Peer {
  return {
    clientId: source.clientId,
    role: source.role,
    profile: source.profile,
    presence: source.presence
  };
}

function withPatch(
  peer: Peer,
  field: "presence" | "profile",
  patch: PeerMetadata
): Peer {
  return {
    ...peer,
    [field]: {
      ...peer[field],
      ...patch
    }
  };
}

export class ClientRoom<
  TClientMessage = unknown,
  TServerMessage = unknown
> extends Emitter<RoomEventMap<TServerMessage>>
  implements Room<TClientMessage, TServerMessage> {
  readonly id: string;

  #state: ClientRoomState = "idle";
  #clientId: string | null = null;
  #previousClientId: string | null = null;
  #self: Peer | null = null;
  #rights = kNoRights;
  #peers = new Map<string, Peer>();
  #presence: Record<string, unknown> = {};
  #resume: (() => unknown) | null = null;
  #claimedProfile: PeerMetadata;
  #parser: RoomMessageParser<TServerMessage> | undefined;
  #send: (envelope: ClientEnvelope) => void;
  #onLeave: () => void;

  constructor(
    options: ClientRoomOptions<TServerMessage>
  ) {
    super();
    this.setMaxListeners(kMaxListenersPerEvent);
    this.id = options.id;
    this.#claimedProfile = options.profile;
    this.#parser = options.parser;
    this.#send = options.send;
    this.#onLeave = options.onLeave;
  }

  get clientId(): string | null {
    return this.#clientId;
  }

  get peers(): ReadonlyMap<string, Peer> {
    return this.#peers;
  }

  get profile(): PeerMetadata {
    return this.#self?.profile ?? this.#claimedProfile;
  }

  get role(): string {
    return this.#self?.role ?? DEFAULT_ROLE;
  }

  get rights(): RoomRights {
    return this.#rights;
  }

  can(
    event: string
  ): Right {
    return this.#rights[event] ?? "void";
  }

  join(): void {
    if (this.#state === "left") {
      throw new Error(
        `Room "${this.id}" was left; get a new handle from client.room().`
      );
    }
    if (this.#state === "joined") {
      return;
    }

    this.#state = "joined";
    this.#sendJoin();
  }

  rejoin(): void {
    if (this.#state === "joined") {
      this.#sendJoin();
    }
  }

  suspend(): void {
    if (this.#state !== "joined") {
      return;
    }

    this.#previousClientId = this.#clientId ?? this.#previousClientId;
    this.#clientId = null;
    const clientIds = [...this.#peers.keys()];
    this.#peers.clear();
    for (const clientId of clientIds) {
      this.emit("peer-left", {
        clientId
      });
    }
  }

  resumeWith(
    source: (() => unknown) | null
  ): void {
    this.#resume = source;
  }

  send(
    payload: TClientMessage
  ): void {
    this.#send({
      room: this.id,
      kind: "message",
      payload
    });
  }

  updatePresence(
    patch: PeerMetadata
  ): void {
    Object.assign(this.#presence, patch);
    if (this.#state === "joined") {
      this.#send({
        room: this.id,
        kind: "presence",
        patch
      });
    }
  }

  resync(): void {
    if (this.#state === "joined") {
      this.#send({
        room: this.id,
        kind: "resync"
      });
    }
  }

  leave(): void {
    if (this.#state === "left") {
      return;
    }
    if (this.#state === "joined") {
      this.#send({
        room: this.id,
        kind: "leave"
      });
    }

    this.#state = "left";
    this.#onLeave();
    this.#peers.clear();
    this.#clientId = null;
    this.#previousClientId = null;
    this.#self = null;
    this.#rights = kNoRights;
    this.emit("left");
  }

  receive(
    envelope: ServerEnvelope
  ): void {
    switch (envelope.kind) {
      case "message":
        this.#receiveMessage(envelope.payload);
        break;
      case "sync":
        this.#admit(envelope);
        break;
      case "peer-joined":
        this.#addPeer(envelope);
        break;
      case "peer-left":
        this.#removePeer(envelope.clientId);
        break;
      case "peer-presence":
        this.#patchMember(envelope, "presence");
        break;
      case "peer-profile":
        this.#patchMember(envelope, "profile");
        break;
      case "denied":
      case "error":
        if (envelope.kind === "denied" && envelope.event === JOIN_EVENT) {
          this.suspend();
          this.#self = null;
          this.#replaceRights(kNoRights);
        }
        this.emit(envelope.kind, {
          event: envelope.event,
          reason: envelope.reason,
          ...(envelope.seq === undefined ? {} : { seq: envelope.seq }),
          ...(envelope.requestId === undefined ?
            {} :
            { requestId: envelope.requestId })
        });
        break;
      default:
        unknownEnvelopeKind(envelope);
    }
  }

  #sendJoin(): void {
    const resume = this.#resume?.();
    const replaces = this.#previousClientId;

    this.#send({
      room: this.id,
      kind: "join",
      profile: this.#claimedProfile,
      presence: { ...this.#presence },
      ...(resume === undefined ? {} : { resume }),
      ...(replaces === null ? {} : { replaces })
    });
  }

  #receiveMessage(
    payload: unknown
  ): void {
    if (this.#parser === undefined) {
      this.emit("message", payload as TServerMessage);

      return;
    }

    const parsed = this.#parser.parse(payload);
    if (parsed.ok) {
      this.emit("message", parsed.val.message);
    }
    else {
      this.emit("malformed", {
        payload,
        errors: parsed.val
      });
    }
  }

  #admit(
    envelope: ServerEnvelopeOf<"sync">
  ): void {
    this.#clientId = envelope.self;
    this.#previousClientId = null;
    this.#self = null;
    this.#peers.clear();

    const clientIds: string[] = [];
    for (const member of envelope.members) {
      if (member.clientId === envelope.self) {
        this.#self = toPeer(member);
      }
      else {
        this.#peers.set(member.clientId, toPeer(member));
        clientIds.push(member.clientId);
      }
    }

    this.#replaceRights(envelope.rights);
    this.emit("sync", {
      self: envelope.self,
      clientIds
    });
  }

  #replaceRights(
    rights: RoomRights
  ): void {
    this.#rights = rights;
    this.emit("rights");
  }

  #addPeer(
    envelope: ServerEnvelopeOf<"peer-joined">
  ): void {
    this.#peers.set(envelope.clientId, toPeer(envelope));
    this.emit("peer-joined", {
      clientId: envelope.clientId
    });
  }

  #removePeer(
    clientId: string
  ): void {
    this.#peers.delete(clientId);
    this.emit("peer-left", {
      clientId
    });
  }

  #patchMember(
    envelope: ServerEnvelopeOf<"peer-presence" | "peer-profile">,
    field: "presence" | "profile"
  ): void {
    const { kind, clientId, patch } = envelope;
    const peer = this.#peers.get(clientId);
    if (peer === undefined && clientId !== this.#clientId) {
      return;
    }

    if (peer !== undefined) {
      this.#peers.set(clientId, withPatch(peer, field, patch));
    }
    else if (this.#self !== null) {
      this.#self = withPatch(this.#self, field, patch);
    }

    this.emit(kind, {
      clientId,
      patch
    });
  }
}
