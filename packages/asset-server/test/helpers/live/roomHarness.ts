// Import Third-party Dependencies
import {
  Server,
  type RightsMap,
  type ServerConnection
} from "@jolly-pixel/network";
import { AssetRoom } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  AssetTags,
  CatalogProjection,
  registerAssetRooms,
  type AnyAssetKindHandler,
  type AssetCommandHeader,
  type AssetKindHandler,
  type ContentRefs
} from "#src/index.ts";
import {
  ACTOR,
  syncHarness,
  type SyncHarness
} from "../backend.ts";
import {
  liveCounterHandler,
  type CounterState
} from "../kinds.ts";
import { bytes } from "../bytes.ts";
import { recordingLogger } from "../logger.ts";
import { recordingClient, type RecordingClient } from "../rooms.ts";

interface ServerEnvelope {
  readonly kind: "message" | "denied" | "error" | "sync";
  readonly payload?: unknown;
  readonly event?: string;
}

export interface RoomHarness extends AsyncDisposable {
  readonly sync: SyncHarness;
  readonly server: Server;
  readonly catalog: CatalogProjection;
  readonly tags: AssetTags;
  readonly assetId: string;
  readonly room: string;
  readonly refusals: string[];
  readonly clients: ReadonlyMap<string, RecordingClient>;
  join(clientId: string, room?: string): Promise<ServerConnection>;
  send(clientId: string, payload: unknown): Promise<void>;
  leave(clientId: string): Promise<void>;
  received(clientId: string, kind: ServerEnvelope["kind"]): ServerEnvelope[];
  payloads(clientId: string): unknown[];
  tag(name: string): Promise<string>;
  eventCount(eventType?: string): Promise<number>;
}

export interface RoomHarnessOptions {
  graceMs?: number;
  handler?: AssetKindHandler<CounterState, AssetCommandHeader, object>;
  extraHandlers?: AnyAssetKindHandler[];
  contentRefs?: ContentRefs;
  /**
   * Rights of the `default` role every harness client joins with.
   */
  rights?: RightsMap;
  /**
   * The asset the rooms open, a counter at `a.counter` by default.
   */
  asset?: {
    readonly kind: string;
    readonly path: string;
    /**
     * @default the kind's scaffold
     */
    readonly data?: Uint8Array;
  };
}

export async function roomHarness(
  options: RoomHarnessOptions = {}
): Promise<RoomHarness> {
  const { graceMs = 1_000 } = options;
  const sync = await syncHarness({
    handlers: [
      options.handler ?? liveCounterHandler(),
      ...options.extraHandlers ?? []
    ],
    snapshot: { delay: 0, maxDelay: 0 }
  });

  const asset = options.asset ?? {
    kind: "counter",
    path: "a.counter",
    data: bytes("0")
  };
  const created = (await sync.writer.create({
    path: asset.path,
    ...(asset.data === undefined ? {} : { data: asset.data }),
    actor: ACTOR
  })).unwrap();
  await sync.projector.flush();

  const catalog = new CatalogProjection({ projector: sync.projector });
  catalog.load();
  catalog.start();

  const server = new Server({
    roomGraceMs: graceMs,
    rights: options.rights
  });
  const { logger, records } = recordingLogger();
  const tags = new AssetTags({
    eventStore: sync.eventStore,
    projector: sync.projector,
    writer: sync.writer,
    flush: sync.flush,
    backups: sync.backups,
    kinds: sync.kinds
  });
  try {
    registerAssetRooms({
      server,
      events: sync.eventStore.writer,
      kinds: sync.kinds,
      catalog,
      source: sync.source,
      states: sync.states,
      flush: sync.flush,
      tags,
      contentRefs: options.contentRefs,
      logger
    });
  }
  catch (error) {
    await server.close();
    catalog.close();
    await sync[Symbol.asyncDispose]();
    throw error;
  }

  const clients = new Map<string, RecordingClient>();
  const connections = new Map<string, ServerConnection>();
  const defaultRoom = new AssetRoom(asset.kind, created.assetId).toString();

  function received(
    clientId: string,
    kind: ServerEnvelope["kind"]
  ): ServerEnvelope[] {
    const envelopes = (clients.get(clientId)?.received ?? []) as ServerEnvelope[];

    return envelopes.filter((envelope) => envelope.kind === kind);
  }

  return {
    sync,
    server,
    catalog,
    tags,
    clients,
    assetId: created.assetId,
    room: defaultRoom,
    received,
    payloads: (clientId) => received(clientId, "message").map(({ payload }) => payload),
    async tag(name) {
      (await tags.create({
        assetId: created.assetId,
        name,
        actor: ACTOR
      })).unwrap();

      return new AssetRoom(asset.kind, created.assetId, name).toString();
    },
    async eventCount(eventType) {
      const events = await sync.eventStore.reader.list(created.assetId);

      return events.filter((event) => eventType === undefined || event.eventType === eventType).length;
    },
    get refusals() {
      return records
        .filter((record) => record.message === "asset room refused")
        .map((record) => String(record.metadata.reason));
    },
    async join(clientId, room = defaultRoom) {
      const handle = recordingClient(clientId);
      clients.set(clientId, handle);
      const connection = server.connect(handle, { subject: handle.id, role: "default" });
      connections.set(clientId, connection);
      await connection.receive({ room, kind: "join" });

      return connection;
    },
    async send(clientId, payload) {
      await connections.get(clientId)?.receive({
        room: defaultRoom,
        kind: "message",
        payload
      });
    },
    async leave(clientId) {
      await connections.get(clientId)?.receive({ room: defaultRoom, kind: "leave" });
    },
    async [Symbol.asyncDispose]() {
      await server.close();
      catalog.close();
      await sync[Symbol.asyncDispose]();
    }
  };
}
