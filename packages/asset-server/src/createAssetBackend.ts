// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import type { Server } from "@jolly-pixel/network";
import type { AssetSource } from "@jolly-pixel/asset-source";
import type { Result } from "@openally/result";
import { AsyncTeardown } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { ensureStateGitignore } from "./storage/stateDirectory.ts";
import {
  ASSET_CHECKPOINT_EVENT_TYPES,
  type AssetEventDataMap
} from "./model/events/AssetEvents.ts";
import { retainedPartEvents } from "./model/events/retainedPartEvents.ts";
import { AssetIndex } from "./storage/AssetIndex.ts";
import { AssetKindRegistry } from "./model/kinds/AssetKindRegistry.ts";
import type { AnyAssetKindHandler } from "./model/kinds/AssetKindHandler.ts";
import { ProjectionState } from "./storage/projection/ProjectionState.ts";
import { AssetProjector } from "./storage/projection/AssetProjector.ts";
import { AssetStateStore } from "./live/AssetStateStore.ts";
import { AssetWriter } from "./storage/writer/AssetWriter.ts";
import { SnapshotScheduler } from "./live/SnapshotScheduler.ts";
import type { SnapshotPolicy } from "./live/SnapshotPolicy.ts";
import type { ReconcileReport } from "./storage/reconcile/Reconciler.ts";
import {
  SourceSync,
  type ReconcilePolicy
} from "./storage/reconcile/SourceSync.ts";
import { traceAppends } from "./storage/traceAppends.ts";
import { CatalogProjection } from "./catalog/CatalogProjection.ts";
import { CatalogActivity } from "./catalog/CatalogActivity.ts";
import { CatalogFolders } from "./catalog/CatalogFolders.ts";
import { AssetBuilds } from "./catalog/derived/AssetBuilds.ts";
import { AssetPreviews } from "./catalog/derived/AssetPreviews.ts";
import {
  CatalogExtension,
  type CatalogBackend,
  type CatalogPolicy
} from "./catalog/room/CatalogExtension.ts";
import { backfillDependencies } from "./catalog/backfillDependencies.ts";
import { registerAssetRooms } from "./live/registerAssetRooms.ts";
import type { ContentRefs } from "./live/ContentRefs.ts";
import { AssetTags } from "./catalog/tags/AssetTags.ts";
import { AssetBackups } from "./storage/AssetBackups.ts";
import { AssetPartFiles } from "./storage/AssetPartFiles.ts";
import {
  seedAssetSource,
  type AssetSeed
} from "./storage/seedAssetSource.ts";
import {
  silentLogger,
  type Logger
} from "./common/logger.ts";

export interface CompactionPolicy {
  /**
   * Drops the events superseded by each asset's newest lifecycle checkpoint
   * before the projections load.
   *
   * Destructive and irreversible: it trades the editing history nothing
   * reads for a log that stops growing without bound.
   * @default false
   */
  onOpen?: boolean;
  /**
   * Drops the events superseded by an asset's newest lifecycle checkpoint
   * before each of its snapshots.
   * @default onOpen
   */
  onSnapshot?: boolean;
}

export interface AssetBackendTuning {
  /**
   * Snapshot cadence of every asset kind.
   */
  snapshot?: SnapshotPolicy;
  catalog?: CatalogPolicy;
  reconcile?: ReconcilePolicy;
  compaction?: CompactionPolicy;
  /**
   * Extra entries for the `.gitignore` of the state directory, relative to
   * that directory.
   */
  stateIgnores?: string[];
}

export interface AssetBackendOptions extends AssetBackendTuning {
  source: AssetSource;
  eventStore: EventStore.TypedEventStore<AssetEventDataMap>;
  /**
   * Kind handlers. The built-in `binary` fallback is always present and
   * claims whatever these do not.
   */
  handlers?: AnyAssetKindHandler[];
  /**
   * Documents written when the source is empty and nothing was ever logged.
   */
  seed?: AssetSeed;
  logger?: Logger;
}

export interface AssetBackend extends CatalogBackend, AsyncDisposable {
  readonly builds: AssetBuilds;
  readonly eventStore: EventStore.TypedEventStore<AssetEventDataMap>;

  reconcile(): Promise<Result<ReconcileReport, Error>>;

  replaceSnapshotPolicy(
    policy: SnapshotPolicy
  ): void;

  attach(
    server: Server,
    options?: AssetBackendAttachOptions
  ): () => void;

  close(): Promise<void>;
}

export interface AssetBackendAttachOptions {
  graceMs?: number;
  /**
   * Lets binary kinds that opt in send their snapshot as a content ref,
   * served by a content handler reading the same instance.
   */
  contentRefs?: ContentRefs;
}

export async function createAssetBackend(
  options: AssetBackendOptions
): Promise<AssetBackend> {
  const teardown = new AsyncTeardown();
  try {
    return await assembleAssetBackend(options, teardown);
  }
  catch (error) {
    return teardown.unwind(error);
  }
}

async function assembleAssetBackend(
  options: AssetBackendOptions,
  teardown: AsyncTeardown
): Promise<AssetBackend> {
  const {
    source,
    eventStore,
    handlers = [],
    seed,
    logger = silentLogger()
  } = options;
  const compactOnOpen = options.compaction?.onOpen ?? false;
  const compactOnSnapshot = options.compaction?.onSnapshot ?? compactOnOpen;

  teardown.defer(traceAppends(eventStore, logger));
  const kinds = new AssetKindRegistry(handlers);
  const partFiles = new AssetPartFiles(kinds);
  await ensureStateGitignore(source, options.stateIgnores);

  if (compactOnOpen) {
    const report = await eventStore.compact({
      checkpointEventTypes: ASSET_CHECKPOINT_EVENT_TYPES,
      keep: await retainedPartEvents(eventStore)
    });
    logger
      .withMetadata(report)
      .debug("event log compacted");
  }

  const isNew = (await eventStore.reader.listAll({ limit: 1 })).length === 0;
  if (seed !== undefined && isNew && (await source.list()).length === 0) {
    await seedAssetSource(
      source,
      typeof seed === "function" ? await seed() : seed,
      { handlers }
    );
  }
  const state = isNew ?
    new ProjectionState(source) :
    await ProjectionState.load(source, logger);
  const backups = new AssetBackups(source, logger);
  const projector = new AssetProjector({
    source,
    eventStore,
    state,
    backups,
    partFiles,
    logger
  });
  await projector.load();
  projector.start();
  teardown.defer(() => projector.close());

  const catalog = new CatalogProjection({ projector });
  catalog.load();
  catalog.start();
  teardown.defer(() => catalog.close());

  const states = new AssetStateStore({
    eventStore,
    kinds,
    logger
  });
  states.start();
  teardown.defer(() => states.close());

  const writer = new AssetWriter({
    source,
    eventStore,
    kinds,
    projector,
    assetIndex: await AssetIndex.load(source, logger),
    logger
  });
  teardown.defer(() => writer.close());

  const scheduler = new SnapshotScheduler({
    eventStore,
    states,
    projector,
    writer,
    snapshot: options.snapshot,
    compact: compactOnSnapshot,
    logger
  });
  scheduler.start();
  teardown.defer(() => scheduler.close());

  async function flush(
    assetId?: string
  ): Promise<void> {
    await scheduler.flush(assetId);
    await projector.flush(assetId);
    if (assetId === undefined) {
      await writer.flush();
    }
  }

  const tags = new AssetTags({
    eventStore,
    projector,
    writer,
    flush,
    backups,
    kinds,
    logger
  });

  const folders = new CatalogFolders({
    source,
    catalog,
    flush,
    kinds
  });
  teardown.defer(() => folders.close());

  const sync = new SourceSync({
    ...options.reconcile,
    isNew,
    source,
    projector,
    writer,
    afterPass: () => folders.refresh(),
    partFiles,
    kinds,
    logger
  });
  teardown.defer(() => sync.close());
  await sync.start();

  const backfilled = await backfillDependencies({
    catalog,
    kinds,
    projector,
    writer,
    logger
  });
  if (backfilled > 0) {
    logger
      .withMetadata({ assets: backfilled })
      .info("asset dependencies backfilled");
  }

  const backend: AssetBackend = {
    source,
    eventStore,
    kinds,
    writer,
    catalog,
    activity: new CatalogActivity(),
    folders,
    tags,
    previews: new AssetPreviews({
      catalog,
      kinds,
      source,
      states
    }),
    builds: new AssetBuilds({
      catalog,
      kinds,
      source,
      states
    }),

    flush,
    reconcile: () => sync.reconcile(),
    replaceSnapshotPolicy: (policy) => scheduler.replacePolicy(policy),

    attach(server, attachOptions = {}) {
      server.register(catalogExtension);

      return registerAssetRooms({
        server,
        events: eventStore.writer,
        reader: eventStore.reader,
        kinds,
        catalog,
        source,
        states,
        flush,
        tags,
        graceMs: attachOptions.graceMs,
        contentRefs: attachOptions.contentRefs,
        logger
      });
    },

    close: () => teardown.run(),

    async [Symbol.asyncDispose]() {
      await backend.close();
    }
  };

  const catalogExtension = new CatalogExtension({
    ...options.catalog,
    backend
  });
  teardown.defer(() => catalogExtension.dispose());

  return backend;
}
