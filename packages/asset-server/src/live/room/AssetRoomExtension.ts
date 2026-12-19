// Import Third-party Dependencies
import * as network from "@jolly-pixel/network";
import type * as EventStore from "@jolly-pixel/event-store";
import { TaskChain } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  AssetCommands,
  AssetParts,
  AssetRoomBinding
} from "../../model/kinds/AssetKindHandler.ts";
import type {
  AssetCommandHeader,
  AssetLiveProtocol
} from "../../model/kinds/AssetLiveProtocol.ts";
import {
  toActor,
  isStateNeutral
} from "../../model/events/AssetEvents.ts";
import { storedCommand } from "../../model/kinds/foldAssetEvent.ts";
import type { RecordedCommand } from "../AssetStateStore.ts";
import {
  AssetRoomProtocols,
  assetRoomResumeSchema
} from "./AssetRoomProtocols.ts";
import {
  ASSET_ROOM_DELETED,
  ASSET_ROOM_INLINE_SNAPSHOT,
  ASSET_ROOM_REJECTED,
  type AssetRoomDeletedMessage,
  type AssetRoomInlineSnapshotMessage,
  type AssetRoomRejectedMessage
} from "./messages.ts";
import { attributeCommand } from "./attributeCommand.ts";
import {
  PeerAcks,
  type AcksField
} from "./PeerAcks.ts";
import { SnapshotCache } from "./SnapshotCache.ts";
import {
  PartSubscriptions,
  sender,
  type Send
} from "./PartSubscriptions.ts";

// CONSTANTS
const kDefaultResumeLimit = 1_000;
const kDefaultDepartureTimeout = 5_000;
const kResumeParser = new network.SchemaParser(assetRoomResumeSchema);

export interface AssetRoomExtensionOptions<
  TCommand extends AssetCommandHeader = AssetCommandHeader
> {
  reader?: EventStore.EventReader;
  restore?: Iterable<RecordedCommand<TCommand>>;
  resumeLimit?: number;
  departureTimeout?: number;
  /**
   * The parts of the room's kind. The live protocol then declares `parts`.
   */
  parts?: AssetParts<unknown, TCommand>;
  /**
   * Parts each joining member is subscribed to, for a room that accepts no
   * subscription.
   * @default []
   */
  partsOnJoin?: readonly string[];
}

type AssetSyncMessage = network.NetworkSyncMessage<unknown, unknown>;

interface SnapshotFields extends AcksField {
  refused?: number;
}

interface CatchUp {
  readonly commands: unknown[];
  readonly version: number;
}

export class AssetRoomExtension<
  TCommand extends AssetCommandHeader = AssetCommandHeader,
  TRelay extends object = never
> extends network.Extension<TCommand | TRelay> {
  readonly id: string;
  readonly name: string;
  readonly protocols: network.MessageProtocols;
  override readonly queries: readonly string[];

  #assetId: string;
  #version: () => number | undefined;
  #commands: AssetCommands<unknown, TCommand, TRelay>;
  #protocol: AssetLiveProtocol<TCommand, TRelay>;
  #roomProtocols: AssetRoomProtocols<TCommand, TRelay>;
  #events: EventStore.EventWriter;
  #reader: EventStore.EventReader | null;
  #resumeLimit: number;
  #departureTimeout: number;
  #room: network.RoomBroadcast | null = null;
  #deleted = false;
  #snapshots: SnapshotCache;
  #acks = new PeerAcks();
  #members = new Set<string>();
  #departures = new Map<string, () => void>();
  #parts: PartSubscriptions<TCommand> | null;
  #inbox = new TaskChain();

  constructor(
    binding: AssetRoomBinding,
    commands: AssetCommands<unknown, TCommand, TRelay>,
    protocol: AssetLiveProtocol<TCommand, TRelay>,
    events: EventStore.EventWriter,
    options: AssetRoomExtensionOptions<TCommand> = {}
  ) {
    super();
    if ((options.parts === undefined) !== (protocol.parts === undefined)) {
      throw new TypeError(
        options.parts === undefined ?
          `Asset kind "${binding.kind}" has a live().parts but declares no parts.` :
          `Asset kind "${binding.kind}" declares parts but has no live().parts.`
      );
    }
    if ((commands.relay === undefined) !== (protocol.relay === undefined)) {
      throw new TypeError(
        commands.relay === undefined ?
          `Asset kind "${binding.kind}" has a live().relay but no commands.relay schemas.` :
          `Asset kind "${binding.kind}" has commands.relay schemas but no live().relay.`
      );
    }

    this.id = binding.roomId;
    this.name = binding.kind;
    this.#roomProtocols = AssetRoomProtocols.compile(commands);
    this.queries = this.#roomProtocols.queries;
    this.protocols = this.#roomProtocols.withSnapshot(
      protocol.snapshotSchema,
      protocol.parts?.schema
    );
    this.#assetId = binding.assetId;
    this.#version = binding.version ?? (() => undefined);
    this.#parts = options.parts === undefined || protocol.parts === undefined ?
      null :
      new PartSubscriptions({
        parts: options.parts,
        live: protocol.parts,
        members: this.#members,
        version: this.#version,
        partsOnJoin: options.partsOnJoin ?? [],
        commandSendOptions: commandSendOptions(protocol)
      });
    this.#commands = commands;
    this.#protocol = protocol;
    this.#events = events;
    this.#reader = options.reader ?? null;
    this.#resumeLimit = options.resumeLimit ?? kDefaultResumeLimit;
    this.#departureTimeout = options.departureTimeout ??
      kDefaultDepartureTimeout;
    this.#snapshots = new SnapshotCache(protocol, this.#version);
    this.#restore(options.restore ?? []);
  }

  get deleted(): boolean {
    return this.#deleted;
  }

  markDeleted(): void {
    if (this.#deleted) {
      return;
    }

    this.#deleted = true;
    this.#room?.broadcast({
      type: ASSET_ROOM_DELETED
    } satisfies AssetRoomDeletedMessage);
  }

  async reload(): Promise<void> {
    if (this.#deleted) {
      return;
    }

    this.#protocol.reloaded?.();
    const room = this.#room;
    if (room === null) {
      return;
    }

    await this.#inbox.run(async() => {
      await this.#snapshots.refresh();
      if (!this.#deleted) {
        this.#broadcastSnapshot(room);
      }
    });
  }

  override async onClientConnect(
    client: network.ClientHandle,
    peer: network.RoomPeer,
    context: network.RoomContext
  ): Promise<void> {
    this.#room = context.room;
    this.#members.add(peer.clientId);

    const resume = peer.resume === undefined ?
      null :
      kResumeParser.parse(peer.resume).unwrapOr(null);
    if (resume !== null) {
      await this.#departure(resume.clientId);
    }

    await this.#inbox.run(async() => {
      await this.#snapshots.refresh();
      if (this.#deleted) {
        client.send({
          type: ASSET_ROOM_DELETED
        } satisfies AssetRoomDeletedMessage);

        return;
      }

      const send: Send = client.send.bind(client);
      if (resume === null) {
        this.#sendSnapshot(send, {});
      }
      else {
        await this.#sendResume(send, resume);
      }
      this.#parts?.join(peer.clientId, send);
    });
  }

  override onResync(
    clientId: string,
    context: network.RoomContext
  ): Promise<void> {
    return this.#inbox.run(async() => {
      if (this.#deleted) {
        return;
      }

      const send = sender(context.room, clientId);
      this.#sendSnapshot(send, this.#acks.collectAcks([clientId]));
      this.#parts?.resend(clientId, send);
    });
  }

  override onClientDisconnect(
    clientId: string
  ): void {
    this.#members.delete(clientId);
    this.#parts?.leave(clientId);
    this.#acks.depart(clientId);
    this.#protocol.relay?.leave?.(clientId);
    this.#departures.get(clientId)?.();
  }

  override onMessage(
    clientId: string,
    message: TCommand | TRelay,
    context: network.RoomContext
  ): Promise<void> | void {
    if (this.#deleted) {
      return;
    }
    if (this.#roomProtocols.routesToRelay(message)) {
      this.#protocol.relay?.receive(clientId, message, context.room);

      return;
    }

    return this.#inbox.run(
      () => this.#receive(clientId, message, context)
    );
  }

  async #receive(
    clientId: string,
    message: TCommand,
    context: network.RoomContext
  ): Promise<void> {
    if (this.#deleted) {
      return;
    }
    if (this.#roomProtocols.isPartRequest(message)) {
      this.#parts?.request(clientId, message, sender(context.room, clientId));

      return;
    }
    if (this.#roomProtocols.isInlineSnapshotRequest(message)) {
      this.#sendInlineSnapshot(sender(context.room, clientId));

      return;
    }

    const command = attributeCommand(message, clientId);
    this.#acks.record(clientId, command.seq);

    const arbitration = this.#protocol.arbitrate(command);
    if (arbitration === null) {
      this.#resync(
        clientId,
        context.room,
        command,
        null
      );

      return;
    }

    const appended = await this.#events.append({
      assetType: this.name,
      assetId: this.#assetId,
      eventType: this.#commands.eventType,
      eventData: arbitration.command,
      actor: toActor(context.identity)
    });
    if (!appended.ok) {
      context.room.sendTo(clientId, {
        type: ASSET_ROOM_REJECTED,
        reason: appended.val.message
      } satisfies AssetRoomRejectedMessage);
      this.#resync(
        clientId,
        context.room,
        command,
        null
      );

      return;
    }

    arbitration.commit?.(appended.val.eventVersion);
    this.#broadcast(
      clientId,
      context.room,
      arbitration.command,
      appended.val.eventVersion
    );
    if (
      arbitration.command !== command &&
      this.#protocol.authorRebases !== true
    ) {
      this.#resync(
        clientId,
        context.room,
        command,
        arbitration.command
      );
    }
  }

  #restore(
    commands: Iterable<RecordedCommand<TCommand>>
  ): void {
    if (this.#protocol.restore === undefined) {
      return;
    }

    for (const { command, version } of commands) {
      this.#protocol.restore(command, version);
    }
  }

  #departure(
    clientId: string
  ): Promise<void> {
    if (!this.#members.has(clientId)) {
      return Promise.resolve();
    }

    const { promise, resolve } = Promise.withResolvers<void>();
    const departures = this.#departures;
    const timer = setTimeout(done, this.#departureTimeout);
    function done(): void {
      clearTimeout(timer);
      departures.delete(clientId);
      resolve();
    }
    departures.set(clientId, done);

    return promise;
  }

  async #sendResume(
    send: Send,
    resume: network.NetworkResume
  ): Promise<void> {
    const acks = this.#acks.resumedBy(resume.clientId);
    const caughtUp = await this.#catchUp(resume.version);
    if (caughtUp === null) {
      this.#sendSnapshot(send, acks);

      return;
    }

    send({
      type: "catch-up",
      data: caughtUp.commands,
      version: caughtUp.version,
      ...acks
    } satisfies AssetSyncMessage, this.#commandSendOptions);
  }

  async #catchUp(
    from: number | undefined
  ): Promise<CatchUp | null> {
    const current = this.#version();
    if (
      from === undefined ||
      this.#reader === null ||
      current === undefined ||
      from > current ||
      current - from > this.#resumeLimit
    ) {
      return null;
    }

    const events = await this.#reader.list(this.#assetId, from);
    const commands: unknown[] = [];
    let expectedVersion = from + 1;
    for (const event of events) {
      if (event.eventVersion !== expectedVersion++) {
        return null;
      }

      if (event.eventType === this.#commands.eventType) {
        const command = storedCommand(this.#commands, event);
        if (command === null) {
          return null;
        }
        commands.push(command);
      }
      else if (!isStateNeutral(event)) {
        return null;
      }
    }

    return {
      commands,
      version: events.at(-1)?.eventVersion ?? from
    };
  }

  #sendInlineSnapshot(
    send: Send
  ): void {
    const version = this.#version();
    send(
      {
        type: ASSET_ROOM_INLINE_SNAPSHOT,
        data: this.#protocol.snapshot(),
        ...(version === undefined ? {} : { version })
      } satisfies AssetRoomInlineSnapshotMessage,
      { compress: this.#protocol.compressSnapshot === true }
    );
  }

  #broadcastSnapshot(
    room: network.RoomBroadcast
  ): void {
    this.#sendSnapshot(
      (message, options) => room.broadcast(message, options),
      this.#acks.ofEveryone()
    );
    this.#parts?.resendAll(room);
  }

  #sendSnapshot(
    send: Send,
    fields: SnapshotFields
  ): void {
    const { message, compress } = this.#snapshots.current();
    send(
      Object.keys(fields).length === 0 ?
        message :
        {
          ...message,
          ...fields
        },
      { compress }
    );
  }

  #resync(
    clientId: string,
    room: network.RoomBroadcast,
    command: TCommand,
    admitted: TCommand | null
  ): void {
    const correction = this.#protocol.correct?.(
      command,
      admitted
    ) ?? null;
    const acks = this.#acks.collectAcks([clientId]);
    const refused = admitted === null && typeof command.seq === "number" ?
      { refused: command.seq } :
      {};
    if (correction !== null) {
      room.sendTo(clientId, {
        type: "correction",
        data: correction,
        ...acks,
        ...refused
      } satisfies AssetSyncMessage);

      return;
    }

    const send = sender(room, clientId);
    this.#sendSnapshot(send, {
      ...acks,
      ...refused
    });
    this.#parts?.resend(clientId, send);
  }

  #broadcast(
    authorId: string,
    room: network.RoomBroadcast,
    command: TCommand,
    version: number
  ): void {
    const message = this.#toBroadcast(command, version);
    if (this.#parts === null || message.type !== "command") {
      room.broadcast(message, this.#commandSendOptions);

      return;
    }

    this.#parts.broadcast(
      room,
      authorId,
      command,
      Object.freeze(message),
      version
    );
  }

  get #commandSendOptions(): network.SendOptions {
    return commandSendOptions(this.#protocol);
  }

  #toBroadcast(
    command: TCommand,
    version: number
  ): AssetSyncMessage {
    const message = this.#protocol.broadcast?.(command) ?? {
      type: "command",
      data: command
    };

    return message.type === "command" ?
      {
        ...message,
        version
      } :
      {
        ...message,
        version,
        ...this.#acks.ofEveryone()
      };
  }
}

function commandSendOptions(
  protocol: Pick<AssetLiveProtocol, "compressCommands">
): network.SendOptions {
  return {
    compress: protocol.compressCommands === true
  };
}
