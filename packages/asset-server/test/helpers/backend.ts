// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import {
  MemoryAssetSource,
  type AssetSource
} from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  AssetKindRegistry,
  AssetPreviews,
  AssetTags,
  AssetWriter,
  CatalogActivity,
  CatalogFolders,
  type AnyAssetKindHandler,
  type CatalogBackend,
  type CatalogProjection,
  type SnapshotPolicy
} from "#src/index.ts";
import { AssetIndex } from "#src/storage/AssetIndex.ts";
import { AssetBackups } from "#src/storage/AssetBackups.ts";
import { AssetPartFiles } from "#src/storage/AssetPartFiles.ts";
import {
  AssetProjector,
  ProjectionState,
  type AssetProjectorOptions
} from "#src/storage/projection/index.ts";
import { AssetStateStore } from "#src/live/AssetStateStore.ts";
import { SnapshotScheduler } from "#src/live/SnapshotScheduler.ts";
import {
  Reconciler,
  SourceWatcher
} from "#src/storage/reconcile/index.ts";
import { bytes, text } from "./bytes.ts";

// CONSTANTS
export const ACTOR: EventStore.Actor = {
  type: "user",
  id: "alice"
};

export interface AssetActions {
  create(
    path: string,
    content?: string,
    assetId?: string
  ): Promise<EventStore.Event>;
  update(assetId: string, content: string): Promise<EventStore.Event>;
  rename(assetId: string, to: string): Promise<EventStore.Event>;
  remove(assetId: string): Promise<EventStore.Event>;
  read(path: string): Promise<string | null>;
  files(): Promise<Record<string, string>>;
}

export interface SyncHarness extends AssetActions, AsyncDisposable {
  readonly source: AssetSource;
  readonly eventStore: EventStore.EventStore;
  readonly state: ProjectionState;
  readonly backups: AssetBackups;
  readonly projector: AssetProjector;
  readonly states: AssetStateStore;
  readonly scheduler: SnapshotScheduler;
  readonly writer: AssetWriter;
  readonly reconciler: Reconciler;
  readonly watcher: SourceWatcher;
  readonly assetIndex: AssetIndex;
  readonly kinds: AssetKindRegistry;
  readonly partFiles: AssetPartFiles;
  flush(assetId?: string): Promise<void>;
  append(
    assetId: string,
    assetType: string,
    eventType: string,
    eventData: unknown
  ): Promise<EventStore.Event>;
  lifecycle(): Promise<EventStore.Event[]>;
  replay(options?: Partial<AssetProjectorOptions>): Promise<AssetProjector>;
}

export interface SyncHarnessOptions {
  handlers?: AnyAssetKindHandler[];
  snapshot?: SnapshotPolicy;
  source?: AssetSource;
  eventStore?: EventStore.EventStore;
  compact?: boolean;
}

export interface ReadCounter {
  readonly store: EventStore.EventStore;
  readonly read: number;
  reset(): void;
}

export function countingReads(
  store: EventStore.EventStore
): ReadCounter {
  let read = 0;

  const reader: EventStore.EventReader = {
    get: async(...parameters) => {
      const event = await store.reader.get(...parameters);
      if (event !== undefined) {
        read++;
      }

      return event;
    },
    list: (...parameters) => count(store.reader.list(...parameters)),
    listAll: (...parameters) => count(store.reader.listAll(...parameters)),
    async* iterateAll(...parameters) {
      for await (const event of store.reader.iterateAll(...parameters)) {
        read++;
        yield event;
      }
    },
    listFromCheckpoints: (...parameters) => count(
      store.reader.listFromCheckpoints(...parameters)
    )
  };

  async function count(
    reading: Promise<EventStore.Event[]>
  ): Promise<EventStore.Event[]> {
    const events = await reading;
    read += events.length;

    return events;
  }

  return {
    store: {
      writer: store.writer,
      reader,
      tags: store.tags,
      subscribe: (listener, options) => store.subscribe(listener, options),
      subscribeRejections: (listener) => store.subscribeRejections(listener),
      compact: (options) => store.compact(options),
      close: () => store.close(),
      [Symbol.asyncDispose]: () => store.close()
    },
    get read() {
      return read;
    },
    reset() {
      read = 0;
    }
  };
}

export function assetActions(
  writer: Pick<AssetWriter, "create" | "update" | "rename" | "remove">,
  source: AssetSource
): AssetActions {
  return {
    async create(
      path,
      content,
      assetId
    ) {
      return (await writer.create({
        path,
        data: content === undefined ? undefined : bytes(content),
        assetId,
        actor: ACTOR
      })).unwrap();
    },
    async update(assetId, content) {
      return (await writer.update({
        assetId,
        data: bytes(content),
        actor: ACTOR
      })).unwrap();
    },
    async rename(assetId, to) {
      return (await writer.rename({ assetId, to, actor: ACTOR })).unwrap();
    },
    async remove(assetId) {
      return (await writer.remove({ assetId, actor: ACTOR })).unwrap();
    },
    async read(path) {
      return await source.exists(path) ? text(await source.read(path)) : null;
    },
    async files() {
      const paths = await source.list();

      return Object.fromEntries(await Promise.all(
        paths.map(async(path) => [path, text(await source.read(path))])
      ));
    }
  };
}

export async function syncHarness(
  options: SyncHarnessOptions = {}
): Promise<SyncHarness> {
  const source = options.source ?? new MemoryAssetSource();
  const ownsEventStore = options.eventStore === undefined;
  const eventStore = options.eventStore ?? EventStore.persistence.memory();
  const kinds = new AssetKindRegistry(options.handlers ?? []);
  const partFiles = new AssetPartFiles(kinds);
  const state = await ProjectionState.load(source);
  const backups = new AssetBackups(source);
  const projector = new AssetProjector({
    source,
    eventStore,
    state,
    backups,
    partFiles
  });
  await projector.load();
  projector.start();

  const states = new AssetStateStore({ eventStore, kinds });
  states.start();

  const assetIndex = await AssetIndex.load(source);
  const writer = new AssetWriter({
    source,
    eventStore,
    kinds,
    projector,
    assetIndex
  });

  const scheduler = new SnapshotScheduler({
    eventStore,
    states,
    projector,
    writer,
    snapshot: options.snapshot,
    compact: options.compact
  });
  scheduler.start();

  const reconciler = new Reconciler({
    source,
    projector,
    writer,
    partFiles,
    kinds
  });
  const watcher = new SourceWatcher({
    source,
    onChange: async(files) => {
      if (files.size > 0) {
        await reconciler.reconcile(files);
      }
    },
    debounce: 100
  });

  return {
    source,
    eventStore,
    state,
    backups,
    projector,
    states,
    scheduler,
    writer,
    reconciler,
    watcher,
    assetIndex,
    kinds,
    partFiles,
    async flush(assetId) {
      await scheduler.flush(assetId);
      await projector.flush(assetId);
    },
    ...assetActions(writer, source),
    async append(
      assetId,
      assetType,
      eventType,
      eventData
    ) {
      return (await eventStore.writer.append({
        assetId,
        assetType,
        eventType,
        eventData,
        actor: ACTOR
      })).unwrap();
    },
    lifecycle: () => eventStore.reader.listAll({ eventTypePrefix: "asset." }),
    async replay(overrides) {
      const replayed = new AssetProjector({
        source,
        eventStore,
        state,
        backups,
        partFiles,
        ...overrides
      });
      await replayed.load();

      return replayed;
    },
    async [Symbol.asyncDispose]() {
      await watcher.close();
      await scheduler.close();
      await projector.close();
      states.close();
      if (ownsEventStore) {
        eventStore.close();
      }
    }
  };
}

export function catalogBackend(
  sync: SyncHarness,
  catalog: CatalogProjection
): CatalogBackend {
  const {
    source,
    kinds,
    writer,
    flush
  } = sync;

  return {
    source,
    kinds,
    writer,
    catalog,
    flush,
    activity: new CatalogActivity(),
    folders: new CatalogFolders({
      source,
      catalog,
      flush,
      kinds
    }),
    tags: new AssetTags({
      eventStore: sync.eventStore,
      projector: sync.projector,
      writer,
      flush,
      backups: sync.backups,
      kinds
    }),
    previews: new AssetPreviews({
      catalog,
      kinds,
      source,
      states: sync.states
    })
  };
}
