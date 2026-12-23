// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import type { RoomContext } from "@jolly-pixel/network";
import {
  Err,
  Ok
} from "@openally/result";

// Import Internal Dependencies
import {
  AssetRoomExtension,
  type AssetCommands,
  type AssetLiveProtocol,
  type AssetRoomExtensionOptions
} from "#src/index.ts";
import { ACTOR } from "../backend.ts";
import { counterSnapshotSchema } from "../protocols.ts";
import {
  COUNTER_ROOM_ASSET_ID,
  counterRoomBinding,
  counterRoomCommands,
  recordingClient,
  recordingRoom,
  roomPeer,
  type DirectMessage
} from "../rooms.ts";

export interface RoomCommand {
  action: string;
  clientId?: string;
  seq?: number;
  timestamp?: number;
}

export interface CommandRoomOptions {
  protocol?: Partial<AssetLiveProtocol<RoomCommand>>;
  upcast?: AssetCommands["upcast"];
  extension?: AssetRoomExtensionOptions<RoomCommand>;
  appendError?: string;
}

export interface CommandRoom {
  readonly extension: AssetRoomExtension<RoomCommand>;
  readonly context: RoomContext;
  readonly broadcasts: unknown[];
  readonly direct: DirectMessage[];
  readonly log: EventStore.Event[];
  record(
    eventType: string,
    eventData?: unknown,
    actor?: EventStore.Actor
  ): EventStore.Event;
  join(clientId: string, resume?: unknown): Promise<unknown[]>;
  send(clientId: string, command?: Partial<RoomCommand>): Promise<void>;
}

export function commandRoom(
  options: CommandRoomOptions = {}
): CommandRoom {
  const log: EventStore.Event[] = [];
  let head = 0;
  function record(
    eventType: string,
    eventData: unknown = {},
    actor: EventStore.Actor = ACTOR
  ): EventStore.Event {
    head++;
    const event = {
      assetId: COUNTER_ROOM_ASSET_ID,
      assetType: "counter",
      eventType,
      eventData,
      actor,
      eventId: head,
      eventVersion: head,
      createdAt: ""
    };
    log.push(event);

    return event;
  }

  const extension = new AssetRoomExtension<RoomCommand>(
    counterRoomBinding({ version: () => head }),
    counterRoomCommands<RoomCommand>(options.upcast),
    {
      snapshotSchema: counterSnapshotSchema,
      snapshot: () => {
        return { value: head };
      },
      arbitrate: (command) => {
        return { command };
      },
      ...options.protocol
    },
    {
      append: async({ eventType, eventData, actor, ...input }) => {
        if (options.appendError !== undefined) {
          const error = new Error(options.appendError);

          return Err(error);
        }

        return Ok(Object.assign(record(eventType, eventData, actor), input));
      }
    },
    {
      reader: {
        get: async(_assetId, version) => log.find((event) => event.eventVersion === version),
        list: async(_assetId, from = 0) => log.filter((event) => event.eventVersion > from),
        listAll: async() => [],
        async* iterateAll() {
          yield* [];
        },
        listFromCheckpoints: async() => []
      },
      ...options.extension
    }
  );
  const { context, broadcasts, direct } = recordingRoom();

  return {
    extension,
    context,
    broadcasts,
    direct,
    log,
    record,
    async join(clientId, resume) {
      const client = recordingClient(clientId);
      await extension.onClientConnect(client, roomPeer(clientId, resume), context);

      return client.received;
    },
    async send(clientId, command = {}) {
      await extension.onMessage(clientId, { action: "increment", ...command }, context);
    }
  };
}
