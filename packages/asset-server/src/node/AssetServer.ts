// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import {
  MemoryAssetSource,
  type AssetSource
} from "@jolly-pixel/asset-source";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";
import * as EventStore from "@jolly-pixel/event-store";
import {
  Server,
  type Extension,
  type AuthenticationProvider,
  type RightsMap,
  type RoomAdmission
} from "@jolly-pixel/network";
import {
  databaseFiles,
  replicationFolder
} from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import { EVENTS_DB_PATH } from "../storage/stateDirectory.ts";
import type { AnyAssetKindHandler } from "../model/kinds/AssetKindHandler.ts";
import type { AssetEventDataMap } from "../model/events/AssetEvents.ts";
import {
  createAssetBackend,
  type AssetBackend,
  type AssetBackendTuning
} from "../createAssetBackend.ts";
import type { Logger } from "../common/logger.ts";
import { ContentRefs } from "../live/ContentRefs.ts";
import {
  createContentHandler,
  type ContentHandler,
  type ContentHandlerOptions
} from "./contentHandler.ts";
import type { AssetSeed } from "../storage/seedAssetSource.ts";

export interface AssetServerOptions {
  /**
   * Filesystem root of the project, behind the default source and the
   * default event log.
   */
  root: string;
  handlers?: AnyAssetKindHandler[];
  /**
   * Documents written when the source is empty and nothing was ever logged.
   */
  seed?: AssetSeed;
  /**
   * Swaps the default source and event log for in-memory ones, so the
   * server never reads or writes `root`.
   * @default false
   */
  inMemory?: boolean;
  /**
   * @default FilesystemAssetSource on `root`, or MemoryAssetSource when
   * `inMemory`
   */
  source?: AssetSource;
  /**
   * Extra globs the default filesystem source ignores, matched against
   * root-relative POSIX paths, such as `PackageResolver.ignoreGlobs`.
   */
  ignore?: readonly string[];
  /**
   * @default sqlite log inside the project state directory, or an
   * in-memory log when `inMemory`
   */
  eventStore?: EventStore.TypedEventStore<AssetEventDataMap>;
  /**
   * Extensions registered before the asset rooms are attached.
   */
  extensions?: Extension[];
  rights?: RightsMap;
  defaultRole?: string;
  auth?: AuthenticationProvider;
  admits?: RoomAdmission;
  /**
   * @default the logger of the network server
   */
  logger?: Logger;
  /**
   * Grace period, in milliseconds, before an empty asset room is evicted.
   */
  roomGraceMs?: number;
  /**
   * `compaction.onOpen` defaults to `true` here.
   */
  backend?: AssetBackendTuning;
  /**
   * Lets binary kinds that opt in send their snapshot as a content ref,
   * served over HTTP by `contentHandler`.
   */
  content?: ContentHandlerOptions;
}

interface AssetServerParts {
  source: AssetSource;
  eventStore: EventStore.TypedEventStore<AssetEventDataMap>;
  backend: AssetBackend;
  network: Server;
  contentHandler: ContentHandler;
  resources: AsyncDisposableStack;
}

export class AssetServer implements AsyncDisposable {
  static async open(
    options: AssetServerOptions
  ): Promise<AssetServer> {
    const {
      root,
      handlers = [],
      seed,
      inMemory = false,
      extensions = [],
      rights,
      defaultRole,
      auth,
      admits,
      logger,
      roomGraceMs,
      backend: tuning = {}
    } = options;

    const source = options.source ?? (
      inMemory ?
        new MemoryAssetSource() :
        new FilesystemAssetSource(root, {
          ignore: options.ignore
        })
    );
    await using opening = new AsyncDisposableStack();
    const eventStore = options.eventStore ?? opening.use(inMemory ?
      EventStore.persistence.memory<AssetEventDataMap>() :
      await EventStore.persistence.sqlite<AssetEventDataMap>(
        path.join(root, EVENTS_DB_PATH)
      ));

    const network = new Server({
      rights,
      defaultRole,
      auth,
      admits,
      roomGraceMs,
      logger
    });
    const backend = opening.use(await createAssetBackend({
      ...tuning,
      stateIgnores: [
        ...databaseFiles(path.basename(EVENTS_DB_PATH)),
        replicationFolder(path.basename(EVENTS_DB_PATH)),
        ...tuning.stateIgnores ?? []
      ],
      compaction: {
        ...tuning.compaction,
        onOpen: tuning.compaction?.onOpen ?? true
      },
      source,
      eventStore,
      handlers,
      seed,
      logger: network.logger
    }));
    for (const extension of extensions) {
      network.register(extension);
    }
    const contentRefs = options.content === undefined ?
      undefined :
      new ContentRefs();
    opening.defer(backend.attach(network, { contentRefs }));

    return new AssetServer({
      source,
      eventStore,
      backend,
      network,
      contentHandler: contentRefs === undefined ?
        (_request, _response, next) => next() :
        createContentHandler(contentRefs, options.content),
      resources: opening.move()
    });
  }

  readonly source: AssetSource;
  readonly eventStore: EventStore.TypedEventStore<AssetEventDataMap>;
  readonly backend: AssetBackend;
  readonly network: Server;
  readonly contentHandler: ContentHandler;

  #resources: AsyncDisposableStack;

  private constructor(
    parts: AssetServerParts
  ) {
    this.source = parts.source;
    this.eventStore = parts.eventStore;
    this.backend = parts.backend;
    this.network = parts.network;
    this.contentHandler = parts.contentHandler;
    this.#resources = parts.resources;
  }

  async close(): Promise<void> {
    await this.#resources.disposeAsync();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close();
  }
}
