// Import Third-party Dependencies
import { errorMessage, withTimeout } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  describeEnvelopeParseError,
  Envelope,
  type ClientEnvelope
} from "../protocol/envelope/Envelope.ts";
import {
  createLogger,
  type Logger
} from "./logger.ts";
import {
  RightsTable,
  type RightsMap
} from "./rights/RightsTable.ts";
import type { AnyExtension } from "./extension/Extension.ts";
import {
  RoomRegistry,
  type RoomMember
} from "./room/RoomRegistry.ts";
import type { RoomLimits } from "./room/RoomLimits.ts";
import { BypassAuthentication } from "./auth/providers/BypassAuthentication.ts";
import type {
  AuthenticationAttempt,
  AuthenticationProvider,
  PeerIdentity,
  RoomAdmission
} from "./auth/AuthenticationProvider.ts";
import type { RoomResolver } from "./room/RoomResolver.ts";
import {
  ClientSessions,
  type ClientSession
} from "./ClientSessions.ts";
import {
  EnvelopeDispatcher,
  type DispatchOutcome
} from "./EnvelopeDispatcher.ts";
import type { ClientConnection } from "./connection/ClientConnection.ts";
import type { ServerConnection } from "./connection/ServerConnection.ts";
import type { PeerMetadata } from "../protocol/types.ts";
import {
  DISCONNECTED_CLOSE_REASON,
  REAUTHENTICATE_CLOSE_CODE,
  REAUTHENTICATE_CLOSE_REASON,
  REPLACED_CLOSE_CODE,
  REPLACED_CLOSE_REASON,
  UNAUTHORIZED_CLOSE_CODE
} from "../protocol/constants.ts";

// CONSTANTS
const kDisconnectDrainMs = 10_000;

export interface ServerOptions {
  logger?: Logger;
  rights?: RightsMap;
  defaultRole?: string;
  auth?: AuthenticationProvider;
  admits?: RoomAdmission;
  /**
   * Empty resolved-room grace period in milliseconds.
   * @default 30_000
   */
  roomGraceMs?: number;
  limits?: RoomLimits;
  /**
   * When false, outbound messages are identified by their tags without being
   * validated, and a message no tag identifies is dropped.
   * @default true
   */
  validateOutbound?: boolean;
}

export class Server {
  readonly logger: Logger;

  #rooms: RoomRegistry;
  #rights: RightsTable;
  #auth: AuthenticationProvider;
  #sessions = new ClientSessions();
  #dispatcher: EnvelopeDispatcher;
  #unwatch: (() => void)[];

  constructor(
    options: ServerOptions = {}
  ) {
    this.logger = options.logger ?? createLogger();

    this.#rights = new RightsTable(options.rights, options.defaultRole);
    this.#auth = options.auth ?? new BypassAuthentication();
    this.#rooms = new RoomRegistry({
      logger: this.logger,
      rights: this.#rights,
      graceMs: options.roomGraceMs,
      limits: options.limits,
      validateOutbound: options.validateOutbound
    });
    this.#dispatcher = new EnvelopeDispatcher({
      rooms: this.#rooms,
      sessions: this.#sessions,
      admits: options.admits,
      replace: (previous, identity) => this.#replace(previous, identity)
    });
    this.#unwatch = [
      this.#auth.watchRevocations?.(
        (subject) => this.revoke(subject)
      ),
      this.#auth.watchDisconnections?.(
        (subject) => this.disconnect(subject)
      ),
      this.#auth.watchProfiles?.(
        (subject, patch) => this.updateProfile(subject, patch)
      )
    ].filter((stop) => stop !== undefined);
  }

  register(
    extension: AnyExtension
  ): void {
    this.#rooms.register(extension);
  }

  useRoomResolver(
    resolver: RoomResolver | null
  ): void {
    this.#rooms.useResolver(resolver);
  }

  settled(
    roomName?: string
  ): Promise<void> {
    return this.#rooms.settled(roomName);
  }

  replaceRights(
    rights: RightsMap,
    defaultRole?: string
  ): void {
    this.#rights.replace(rights, defaultRole);
    for (const member of [...this.#rooms.deniedMembers()]) {
      void this.#sessions.enqueue(
        member.clientId,
        () => this.#expel(member),
        member.room
      );
    }
  }

  async #expel(
    member: RoomMember
  ): Promise<void> {
    try {
      await this.#rooms.expel(member);
    }
    catch (error) {
      this.logger
        .withMetadata({
          ...member,
          reason: errorMessage(error)
        })
        .error("expel failed");
    }
  }

  revoke(
    subject: string
  ): void {
    this.#closeSubject(
      subject,
      REAUTHENTICATE_CLOSE_CODE,
      REAUTHENTICATE_CLOSE_REASON
    );
  }

  disconnect(
    subject: string
  ): void {
    this.#closeSubject(
      subject,
      UNAUTHORIZED_CLOSE_CODE,
      DISCONNECTED_CLOSE_REASON
    );
  }

  updateProfile(
    subject: string,
    patch: PeerMetadata
  ): void {
    for (const clientId of this.#sessions.updateProfile(subject, patch)) {
      void this.#sessions.drain(clientId).then(
        () => this.#rooms.updateProfile(clientId, patch)
      );
    }
  }

  async close(): Promise<void> {
    for (const stop of this.#unwatch) {
      stop();
    }
    this.#unwatch = [];
    this.#sessions.clear();
    await this.#rooms.close();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close();
  }

  async authenticate(
    attempt: AuthenticationAttempt
  ): Promise<PeerIdentity | null> {
    let identity: PeerIdentity | null = null;
    try {
      identity = await this.#auth.authenticate({
        ...attempt,
        defaultRole: this.#rights.defaultRole
      });
    }
    catch (error) {
      this.logger
        .withError(error)
        .error("authentication provider failed");
    }

    if (identity === null) {
      this.logger
        .withMetadata({
          clientId: attempt.clientId,
          remoteAddress: attempt.remoteAddress,
          outcome: "unauthorized"
        })
        .warn("client rejected");
    }

    return identity;
  }

  connect(
    connection: ClientConnection,
    identity: PeerIdentity
  ): ServerConnection {
    const clientId = connection.id;
    this.#sessions.open(connection, identity);
    this.logger
      .withMetadata({
        clientId,
        subject: identity.subject,
        role: identity.role
      })
      .debug("client connected");

    return {
      id: clientId,
      receive: (raw) => {
        if (this.#sessions.get(clientId)?.closing === null) {
          return this.#receive(clientId, raw);
        }

        return this.#logEnvelope(clientId, null, {
          outcome: "dropped",
          reason: "closed connection"
        });
      },
      close: () => this.#close(clientId)
    };
  }

  #close(
    clientId: string
  ): Promise<void> {
    const session = this.#sessions.get(clientId);
    if (session === undefined) {
      return Promise.resolve();
    }

    session.closing ??= this.#disconnect(session);

    return session.closing;
  }

  async #replace(
    previous: string,
    identity: PeerIdentity
  ): Promise<void> {
    const session = this.#sessions.get(previous);
    if (
      session === undefined ||
      session.identity.subject !== identity.subject
    ) {
      return;
    }

    this.logger
      .withMetadata({
        clientId: previous,
        subject: identity.subject
      })
      .debug("client replaced");
    session.handle.close(REPLACED_CLOSE_CODE, REPLACED_CLOSE_REASON);
    await this.#close(previous);
  }

  async #disconnect(
    session: ClientSession
  ): Promise<void> {
    const clientId = session.handle.id;
    if (!this.#sessions.idle(clientId)) {
      await withTimeout(
        this.#sessions.drain(clientId),
        kDisconnectDrainMs,
        "in-flight activity outlived the disconnect"
      ).catch(() => {
        this.logger
          .withMetadata({
            clientId,
            timeoutMs: kDisconnectDrainMs
          })
          .warn("disconnect stopped waiting for in-flight activity");
      });
    }

    session.departed = true;
    const rooms = await this.#rooms.leaveAll(clientId);
    this.#sessions.close(clientId);
    this.logger
      .withMetadata({ clientId, rooms })
      .debug("client disconnected");
  }

  #receive(
    clientId: string,
    raw: unknown
  ): void | Promise<void> {
    const parsed = Envelope.parseClient(raw);
    if (!parsed.ok) {
      return this.#logEnvelope(clientId, null, {
        outcome: "dropped",
        reason: `malformed envelope: ${describeEnvelopeParseError(parsed.val)}`
      });
    }

    const envelope = parsed.val;
    if (this.#sessions.busy(clientId, envelope.room)) {
      return this.#sessions.enqueue(
        clientId,
        () => this.#processMessage(clientId, envelope),
        envelope.room
      );
    }

    let outcome: DispatchOutcome | Promise<DispatchOutcome>;
    try {
      outcome = this.#dispatcher.dispatch(clientId, envelope);
    }
    catch (error) {
      outcome = {
        outcome: "dropped",
        reason: errorMessage(error)
      };
    }
    if (!(outcome instanceof Promise)) {
      return this.#logEnvelope(clientId, envelope, outcome);
    }

    const started = outcome;

    return this.#sessions.enqueue(
      clientId,
      () => this.#processMessage(clientId, envelope, started),
      envelope.room
    );
  }

  async #processMessage(
    clientId: string,
    envelope: ClientEnvelope,
    started?: Promise<DispatchOutcome>
  ): Promise<void> {
    let outcome: DispatchOutcome;
    try {
      outcome = await (started ?? this.#dispatcher.dispatch(clientId, envelope));
    }
    catch (error) {
      outcome = {
        outcome: "dropped",
        reason: errorMessage(error)
      };
    }

    this.#logEnvelope(clientId, envelope, outcome);
  }

  #closeSubject(
    subject: string,
    code: number,
    reason: string
  ): void {
    for (const handle of this.#sessions.revoke(subject)) {
      void this.#sessions.drain(handle.id).then(
        () => handle.close(code, reason)
      );
    }
  }

  #logEnvelope(
    clientId: string,
    envelope: ClientEnvelope | null,
    outcome: DispatchOutcome
  ): void {
    const dropped = outcome.outcome === "dropped";
    if (!dropped && !this.logger.isLevelEnabled("debug")) {
      return;
    }

    const wideEvent = this.logger.withMetadata({
      clientId,
      ...(envelope === null ? {} : {
        room: envelope.room,
        kind: envelope.kind
      }),
      ...outcome
    });
    if (dropped) {
      wideEvent.warn("envelope handled");

      return;
    }

    wideEvent.debug("envelope handled");
  }
}
