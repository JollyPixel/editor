// Import Third-party Dependencies
import { parseAgentProfile } from "@jolly-pixel/accounts";
import {
  Extension,
  parsePeerProfile,
  type MessageProtocols,
  type RoomBroadcast,
  type RoomContext
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  STUDIO_REQUEST_ASK,
  STUDIO_REQUEST_ASKED,
  STUDIO_REQUEST_REPLIED,
  STUDIO_REQUEST_REPLY,
  STUDIO_REQUEST_ROOM,
  STUDIO_REQUEST_TARGETS,
  studioRequestTimeoutMs,
  type StudioRequestCommand,
  type StudioRequestMessage,
  type StudioTarget
} from "../studioRequest.ts";
import { studioRequestProtocols } from "../studioRequest.schema.ts";

type RequestCommand<TType extends StudioRequestCommand["type"]> = Extract<
  StudioRequestCommand,
  { type: TType; }
>;

export interface StudioRequestExtensionOptions {
  /**
   * How long a studio has to answer a request.
   * @default studioRequestTimeoutMs(body)
   */
  timeoutMs?: number;
}

interface Shell {
  memberId: string;
  assetIds: ReadonlySet<string>;
  play: boolean;
}

interface PendingRequest {
  room: RoomBroadcast;
  golemClientId: string;
  golemRequestId: string;
  shellClientId: string;
  timer: ReturnType<typeof setTimeout>;
}

export class StudioRequestExtension extends Extension<StudioRequestCommand> {
  readonly id = STUDIO_REQUEST_ROOM;
  readonly name = STUDIO_REQUEST_ROOM;
  readonly protocols: MessageProtocols = studioRequestProtocols;

  readonly #timeoutMs: number | undefined;
  #shells = new Map<string, Shell>();
  #pending = new Map<string, PendingRequest>();
  #nextId = 1;

  constructor(
    options: StudioRequestExtensionOptions = {}
  ) {
    super();
    this.#timeoutMs = options.timeoutMs;
  }

  override onMessage(
    clientId: string,
    command: StudioRequestCommand,
    context: RoomContext
  ): void {
    switch (command.type) {
      case STUDIO_REQUEST_TARGETS:
        this.#targets(clientId, command, context);
        break;
      case STUDIO_REQUEST_ASK:
        this.#ask(clientId, command, context);
        break;
      case STUDIO_REQUEST_REPLY:
        this.#reply(clientId, command);
        break;
      default:
        command satisfies never;
    }
  }

  override onClientDisconnect(
    clientId: string
  ): void {
    this.#shells.delete(clientId);
    for (const [id, pending] of this.#pending) {
      if (pending.shellClientId === clientId) {
        this.#settle(id, "The studio closed before it answered.", null);
      }
      else if (pending.golemClientId === clientId) {
        clearTimeout(pending.timer);
        this.#pending.delete(id);
      }
    }
  }

  override dispose(): void {
    for (const pending of this.#pending.values()) {
      clearTimeout(pending.timer);
    }
    this.#pending.clear();
    this.#shells.clear();
  }

  #targets(
    clientId: string,
    command: RequestCommand<typeof STUDIO_REQUEST_TARGETS>,
    context: RoomContext
  ): void {
    const profile = parsePeerProfile(context.identity.profile);
    if (profile.via !== undefined || profile.peerId === undefined) {
      return;
    }

    this.#shells.delete(clientId);
    this.#shells.set(clientId, {
      memberId: profile.peerId,
      assetIds: new Set(command.assetIds),
      play: command.play
    });
  }

  #ask(
    clientId: string,
    command: RequestCommand<typeof STUDIO_REQUEST_ASK>,
    context: RoomContext
  ): void {
    const { room } = context;
    const agent = parseAgentProfile(context.identity.profile ?? {});
    if (agent === null) {
      replyTo(room, clientId, command.requestId, "Only a golem asks the studio.");

      return;
    }

    const shellClientId = this.#findShell(agent.ownerId, command.body.target);
    if (shellClientId === null) {
      replyTo(room, clientId, command.requestId, missingTarget(command.body.target));

      return;
    }

    const id = String(this.#nextId++);
    const timeoutMs = this.#timeoutMs ?? studioRequestTimeoutMs(command.body);
    this.#pending.set(id, {
      room,
      golemClientId: clientId,
      golemRequestId: command.requestId,
      shellClientId,
      timer: setTimeout(
        () => this.#settle(id, `The studio did not answer within ${timeoutMs / 1_000} s.`, null),
        timeoutMs
      )
    });
    room.sendTo(shellClientId, {
      type: STUDIO_REQUEST_ASKED,
      requestId: id,
      body: command.body
    } satisfies StudioRequestMessage);
  }

  #reply(
    clientId: string,
    command: RequestCommand<typeof STUDIO_REQUEST_REPLY>
  ): void {
    const pending = this.#pending.get(command.requestId);
    if (pending?.shellClientId === clientId) {
      this.#settle(command.requestId, command.error, command.result);
    }
  }

  #settle(
    id: string,
    error: string | null,
    result: unknown
  ): void {
    const pending = this.#pending.get(id);
    if (pending === undefined) {
      return;
    }

    clearTimeout(pending.timer);
    this.#pending.delete(id);
    pending.room.sendTo(pending.golemClientId, {
      type: STUDIO_REQUEST_REPLIED,
      requestId: pending.golemRequestId,
      error,
      result: error === null ? result : null
    } satisfies StudioRequestMessage);
  }

  #findShell(
    memberId: string,
    target: StudioTarget
  ): string | null {
    let latest: string | null = null;
    for (const [clientId, shell] of this.#shells) {
      const holds = target.kind === "play" ?
        shell.play :
        shell.assetIds.has(target.assetId);
      if (shell.memberId === memberId && holds) {
        latest = clientId;
      }
    }

    return latest;
  }
}

function replyTo(
  room: RoomBroadcast,
  clientId: string,
  requestId: string,
  error: string
): void {
  room.sendTo(clientId, {
    type: STUDIO_REQUEST_REPLIED,
    requestId,
    error,
    result: null
  } satisfies StudioRequestMessage);
}

function missingTarget(
  target: StudioTarget
): string {
  return target.kind === "play" ?
    "No studio of your owner plays with the profiler: ask them to start \"Play with profiler\"." :
    `No studio of your owner has asset ${target.assetId} open: ask them to open it.`;
}
