// Import Third-party Dependencies
import {
  Ok,
  Err,
  type Result
} from "@openally/result";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  createLogger,
  type Logger
} from "../logger.ts";
import type {
  AnyExtension,
  RoomBroadcast,
  RoomContext
} from "../extension/Extension.ts";
import { RightsTable } from "../rights/RightsTable.ts";
import type { RightsGate } from "../rights/RightsGate.ts";
import {
  RoomMembers,
  type PeerRecord
} from "./RoomMembers.ts";
import { PeerPresence } from "./PeerPresence.ts";
import { ResyncThrottle } from "./ResyncThrottle.ts";
import { SerializedEnvelope } from "./SerializedEnvelope.ts";
import {
  messageReference,
  refusalReason,
  type MessageReference
} from "./refusal.ts";
import {
  lengthLimits,
  type LengthLimited,
  type LengthLimits,
  type RoomLimits
} from "./RoomLimits.ts";
import { MessageParser } from "../../protocol/message/MessageParser.ts";
import {
  JOIN_EVENT,
  MESSAGE_EVENT,
  PRESENCE_EVENT
} from "../../protocol/constants.ts";
import { permits } from "../../protocol/rights.ts";
import { describeErrors } from "../../protocol/schema.ts";
import { encodedLength } from "../../protocol/frame/Frame.ts";
import type { PeerIdentity } from "../auth/AuthenticationProvider.ts";
import type {
  PeerMetadata,
  RoomRights
} from "../../protocol/types.ts";
import type { ConnectedClient } from "../connection/ConnectedClient.ts";
import type { SendOptions } from "../extension/ClientHandle.ts";

// CONSTANTS
const kDefaultResyncIntervalMs = 1_000;

interface OutboundDelivery {
  readonly message: SerializedEnvelope;
  readonly event: string | undefined;
}

interface Refusal {
  clientId: string;
  kind: "denied" | "error";
  event: string;
  reason: string;
  label: string;
  reference?: MessageReference;
}

export interface RoomJoiner {
  handle: ConnectedClient;
  identity: PeerIdentity;
  profile?: PeerMetadata;
  presence?: PeerMetadata;
  resume?: unknown;
}

export interface ServerRoomOptions {
  logger?: Logger;
  limits?: RoomLimits;
  validateOutbound?: boolean;
}

type OutboundEvent = (
  payload: unknown
) => Result<string, string>;

export class ServerRoom {
  readonly id: string;

  get size(): number {
    return this.#members.size;
  }

  has(
    clientId: string
  ): boolean {
    return this.#members.has(clientId);
  }

  #extension: AnyExtension;
  #queries: ReadonlySet<string>;
  #events: ReadonlySet<string>;
  #rights: RightsGate;
  #members: RoomMembers;
  #logger: Logger;
  #roomBroadcast: RoomBroadcast;
  #inbound: MessageParser | null;
  #outboundEvent: OutboundEvent | null;
  #lengthLimits: LengthLimits;
  #resyncs: ResyncThrottle;
  #frozenDeliveries = new WeakMap<object, OutboundDelivery>();

  constructor(
    id: string,
    extension: AnyExtension,
    rights: RightsGate = new RightsTable().scope(extension.name),
    options: ServerRoomOptions = {}
  ) {
    this.id = id;
    this.#extension = extension;
    this.#queries = new Set(extension.queries);
    this.#rights = rights;
    this.#members = new RoomMembers(this.#rights);
    this.#logger = (options.logger ?? createLogger()).child().withContext({
      room: this.id
    });

    this.#lengthLimits = lengthLimits(options.limits);
    this.#resyncs = new ResyncThrottle(
      options.limits?.resyncIntervalMs ?? kDefaultResyncIntervalMs
    );

    const { inbound, outbound } = extension.protocols;
    this.#inbound = inbound === null
      ? null
      : MessageParser.fromProtocol(inbound);
    this.#outboundEvent = outbound === null
      ? null
      : outboundEvent(
        MessageParser.fromProtocol(outbound),
        options.validateOutbound ?? true
      );
    this.#events = new Set([
      PRESENCE_EVENT,
      ...inbound?.events ?? [],
      ...outbound?.events ?? []
    ]);

    this.#roomBroadcast = {
      broadcast: (payload, options) => this.#deliver(payload, options),
      sendTo: (clientId, payload, options) => this.#deliver(
        payload,
        options,
        clientId
      )
    };
  }

  #authorize(
    target: ConnectedClient,
    role: string,
    event: string,
    label: string,
    message?: unknown
  ): boolean {
    if (permits(this.#rights.check(role, event), event, this.#queries)) {
      return true;
    }

    this.#refuse(target, {
      clientId: target.id,
      kind: "denied",
      event,
      reason: refusalReason(role, event),
      label,
      reference: message === undefined ? undefined : messageReference(message)
    });

    return false;
  }

  #withinLimit(
    client: ConnectedClient,
    event: string,
    subject: LengthLimited,
    length: number
  ): boolean {
    if (length <= this.#lengthLimits[subject]) {
      return true;
    }

    this.#refuseLength(client, event, subject);

    return false;
  }

  #refuseLength(
    client: ConnectedClient,
    event: string,
    subject: LengthLimited
  ): void {
    this.#refuse(client, {
      clientId: client.id,
      kind: "error",
      event,
      reason: `${subject} exceeds ${this.#lengthLimits[subject]} JSON characters`,
      label: subject
    });
  }

  #refuse(
    target: ConnectedClient,
    refusal: Refusal
  ): void {
    const {
      clientId,
      kind,
      event,
      reason,
      label,
      reference
    } = refusal;
    target.send({
      room: this.id,
      kind,
      event,
      reason,
      ...reference
    });
    this.#logger
      .withMetadata({
        clientId,
        event,
        outcome: kind === "denied" ? "denied" : "dropped",
        reason
      })
      .debug(label);
  }

  roleRights(
    role: string
  ): RoomRights {
    return this.#rights.resolve(role, this.#events);
  }

  async join(
    joiner: RoomJoiner
  ): Promise<boolean> {
    const {
      handle: client,
      identity,
      profile = {},
      presence = {},
      resume
    } = joiner;
    const clientId = client.id;
    const { role } = identity;
    if (!this.#authorize(client, role, JOIN_EVENT, "join")) {
      return false;
    }
    if (!this.#withinLimit(
      client,
      JOIN_EVENT,
      "profile",
      encodedLength(profile)
    )) {
      return false;
    }
    if (resume !== undefined && !this.#withinLimit(
      client,
      JOIN_EVENT,
      "resume",
      encodedLength(resume)
    )) {
      return false;
    }

    const initialPresence = new PeerPresence();
    if (
      this.#mayPublishOnJoin(client, role, presence) &&
      !initialPresence.patchWithin(presence, this.#lengthLimits.presence)
    ) {
      this.#refuseLength(client, JOIN_EVENT, "presence");

      return false;
    }

    const context: RoomContext = {
      room: this.#roomBroadcast,
      identity
    };
    this.#members.add(clientId, {
      handle: client,
      identity,
      profile,
      presence: initialPresence,
      context
    });
    this.#sendSyncSnapshot(clientId, client, role);
    this.#announceJoin(
      clientId,
      role,
      profile,
      initialPresence.values
    );

    await this.#extension.onClientConnect?.(
      {
        id: clientId,
        send: (data, options) => this.#deliver(data, options, clientId)
      },
      {
        clientId,
        identity,
        profile,
        presence: { ...initialPresence.values },
        ...(resume === undefined ? {} : { resume })
      },
      context
    );
    this.#logger
      .withMetadata({
        clientId,
        role,
        outcome: "admitted"
      })
      .debug("join");

    return true;
  }

  #mayPublishOnJoin(
    client: ConnectedClient,
    role: string,
    presence: PeerMetadata
  ): boolean {
    return Object.keys(presence).length > 0 &&
      this.#authorize(client, role, PRESENCE_EVENT, "join presence");
  }

  #announceJoin(
    clientId: string,
    role: string,
    profile: PeerMetadata,
    presence: PeerMetadata
  ): void {
    const envelope = {
      room: this.id,
      kind: "peer-joined",
      clientId,
      role,
      profile
    } as const;

    this.#members.sendRedacted(
      new SerializedEnvelope({
        ...envelope,
        presence
      }),
      new SerializedEnvelope({
        ...envelope,
        presence: {}
      }),
      PRESENCE_EVENT,
      clientId
    );
  }

  #sendSyncSnapshot(
    clientId: string,
    client: ConnectedClient,
    role: string
  ): void {
    client.send({
      room: this.id,
      kind: "sync",
      self: clientId,
      rights: this.roleRights(role),
      members: this.#members.visibleSnapshot(role)
    });
  }

  async leave(
    clientId: string
  ): Promise<boolean> {
    const record = this.#members.get(clientId);
    if (record === undefined) {
      return false;
    }

    this.#members.remove(clientId);
    this.#resyncs.forget(clientId);
    this.#members.send(new SerializedEnvelope({
      room: this.id,
      kind: "peer-left",
      clientId
    }), undefined, clientId);

    await this.#extension.onClientDisconnect?.(
      clientId,
      record.context
    );
    this.#logger
      .withMetadata({ clientId })
      .debug("leave");

    return true;
  }

  deniedMembers(): IterableIterator<string> {
    return this.#members.deniedWrite(JOIN_EVENT);
  }

  async expel(
    clientId: string
  ): Promise<boolean> {
    const record = this.#members.get(clientId);
    if (
      record === undefined ||
      this.#rights.canWrite(record.identity.role, JOIN_EVENT)
    ) {
      return false;
    }

    this.#refuse(record.handle, {
      clientId,
      kind: "denied",
      event: JOIN_EVENT,
      reason: refusalReason(record.identity.role, JOIN_EVENT),
      label: "expel"
    });

    return this.leave(clientId);
  }

  updateProfile(
    clientId: string,
    patch: PeerMetadata
  ): void {
    const record = this.#members.get(clientId);
    if (record === undefined) {
      return;
    }

    const profile = {
      ...record.profile,
      ...patch
    };
    const limit = this.#lengthLimits.profile;
    if (encodedLength(profile) > limit) {
      this.#logger
        .withMetadata({
          clientId,
          outcome: "dropped",
          reason: `profile exceeds ${limit} JSON characters`
        })
        .error("profile update");

      return;
    }

    record.profile = profile;
    this.#members.send(new SerializedEnvelope({
      room: this.id,
      kind: "peer-profile",
      clientId,
      patch
    }));
  }

  updatePresence(
    clientId: string,
    patch: PeerMetadata
  ): boolean {
    const record = this.#members.get(clientId);
    if (record === undefined) {
      return false;
    }

    this.#patchPresence(
      clientId,
      record,
      patch
    );

    return true;
  }

  #patchPresence(
    clientId: string,
    record: PeerRecord,
    patch: PeerMetadata
  ): void {
    const { role } = record.identity;
    if (!this.#authorize(
      record.handle,
      role,
      PRESENCE_EVENT,
      "presence update"
    )) {
      return;
    }
    if (!record.presence.patchWithin(patch, this.#lengthLimits.presence)) {
      this.#refuseLength(record.handle, PRESENCE_EVENT, "presence");

      return;
    }

    this.#members.send(new SerializedEnvelope({
      room: this.id,
      kind: "peer-presence",
      clientId,
      patch
    }), PRESENCE_EVENT, clientId);

    if (this.#logger.isLevelEnabled("debug")) {
      this.#logger
        .withMetadata({
          clientId,
          role,
          outcome: "applied"
        })
        .debug("presence update");
    }
  }

  message(
    clientId: string,
    payload: unknown
  ): boolean | Promise<boolean> {
    const record = this.#members.get(clientId);
    if (record === undefined) {
      return false;
    }

    return this.#receiveMessage(
      clientId,
      record,
      payload
    )?.then(() => true) ?? true;
  }

  #receiveMessage(
    clientId: string,
    record: PeerRecord,
    payload: unknown
  ): void | Promise<void> {
    const { role } = record.identity;
    if (this.#inbound === null) {
      return this.#deliverMessage(
        clientId,
        record,
        payload
      );
    }

    const parsed = this.#inbound.parse(payload);
    if (!parsed.ok) {
      this.#refuse(record.handle, {
        clientId,
        kind: "error",
        event: MESSAGE_EVENT,
        reason: describeErrors(parsed.val),
        label: "message",
        reference: messageReference(payload)
      });

      return;
    }

    const { event, message } = parsed.val;
    if (
      this.#rights.gated &&
      !this.#authorize(record.handle, role, event, "message", payload)
    ) {
      return;
    }

    return this.#deliverMessage(
      clientId,
      record,
      message
    );
  }

  async resync(
    clientId: string
  ): Promise<boolean> {
    if (!this.has(clientId)) {
      return false;
    }

    await this.#resyncs.request(
      clientId,
      () => this.#runResync(clientId)
    );

    return true;
  }

  async #runResync(
    clientId: string
  ): Promise<void> {
    const record = this.#members.get(clientId);
    if (record === undefined) {
      return;
    }

    try {
      await this.#extension.onResync?.(
        clientId,
        record.context
      );
    }
    catch (error) {
      this.#logger
        .withMetadata({
          clientId,
          outcome: "failed",
          reason: errorMessage(error)
        })
        .error("resync");
    }
  }

  #deliverMessage(
    clientId: string,
    record: PeerRecord,
    message: unknown
  ): void | Promise<void> {
    if (typeof this.#extension.onMessage !== "function") {
      this.#logger
        .withMetadata({
          clientId,
          outcome: "unhandled",
          reason: "extension does not implement onMessage"
        })
        .debug("message");

      return;
    }

    return this.#extension.onMessage(
      clientId,
      message,
      record.context
    );
  }

  async dispose(): Promise<void> {
    this.#members.clear();
    this.#resyncs.clear();
    await this.#extension.dispose?.();
  }

  #deliver(
    payload: unknown,
    options?: SendOptions,
    to?: string
  ): void {
    const delivery = this.#delivery(payload);
    if (delivery === null) {
      return;
    }

    const { message, event } = delivery;
    if (to === undefined) {
      this.#members.send(message, event, undefined, options);
    }
    else {
      this.#members.sendTo(to, message, event, options);
    }
  }

  #delivery(
    payload: unknown
  ): OutboundDelivery | null {
    const frozen = typeof payload === "object" &&
      payload !== null &&
      Object.isFrozen(payload);
    const cached = frozen ? this.#frozenDeliveries.get(payload) : undefined;
    if (cached !== undefined) {
      return cached;
    }

    let event: string | undefined;
    if (this.#outboundEvent !== null) {
      const identified = this.#outboundEvent(payload);
      if (!identified.ok) {
        this.#logger
          .withMetadata({
            outcome: "dropped",
            reason: identified.val
          })
          .error("outbound payload does not match the extension protocol");

        return null;
      }
      event = identified.val;
    }

    const delivery = {
      message: new SerializedEnvelope({
        room: this.id,
        kind: "message",
        payload
      }),
      event
    };
    if (frozen) {
      this.#frozenDeliveries.set(payload, delivery);
    }

    return delivery;
  }
}

function outboundEvent(
  parser: MessageParser,
  validate: boolean
): OutboundEvent {
  if (!validate) {
    return (payload) => {
      const event = parser.identify(payload);

      return event === null ? Err("no tag identifies the payload") : Ok(event);
    };
  }

  return (payload) => {
    const parsed = parser.parse(payload);

    return parsed.ok ? Ok(parsed.val.event) : Err(describeErrors(parsed.val));
  };
}
