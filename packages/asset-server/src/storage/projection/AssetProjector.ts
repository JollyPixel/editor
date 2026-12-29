// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import {
  AssetPathNotFoundError,
  type AssetSource
} from "@jolly-pixel/asset-source";
import { Emitter } from "@openally/emitt";
import {
  asError,
  sha256Hex,
  TaskChain
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  silentLogger,
  type Logger
} from "../../common/logger.ts";
import {
  ASSET_CHECKPOINT_EVENT_TYPES,
  ASSET_EVENT_PREFIX,
  describeRejection,
  parseAssetEvent,
  type AssetEvent,
  type AssetEventRejection,
  type AssetEventType,
  type AssetPartRef
} from "../../model/events/AssetEvents.ts";
import type { AssetProjection } from "./applyProjection.ts";
import { AssetFold } from "./AssetFold.ts";
import type { ProjectionState } from "./ProjectionState.ts";
import type { AssetBackups } from "../AssetBackups.ts";
import type { AssetPartFiles } from "../AssetPartFiles.ts";
import { AssetPartContents } from "../../model/events/AssetPartContents.ts";
import { DeferredSave } from "../DeferredSave.ts";
import { RetryTimer } from "../RetryTimer.ts";

export interface AssetProjectionChange {
  readonly assetId: string;
  readonly eventType: AssetEventType;
  readonly desired: AssetProjection | null;
}

export type AssetProjectorEventMap = {
  changed: (
    change: AssetProjectionChange
  ) => void;
};

export interface AssetProjectorOptions {
  source: AssetSource;
  eventStore: EventStore.EventStore;
  state: ProjectionState;
  backups: Pick<AssetBackups, "add">;
  partFiles: AssetPartFiles;
  logger?: Logger;
}

export class AssetProjector extends Emitter<
  AssetProjectorEventMap
> {
  #source: AssetSource;
  #eventStore: EventStore.EventStore;
  #state: ProjectionState;
  #backups: Pick<AssetBackups, "add">;
  #partFiles: AssetPartFiles;
  #logger: Logger;

  #folds = new Map<string, AssetFold>();
  #paths = new Map<string, string>();
  #dirty = new Set<string>();
  #writing = new Set<string>();
  #alreadyProjected = new Set<string>();
  #queue = new TaskChain();
  #stateSave: DeferredSave;
  #retry = new RetryTimer(() => this.flush());
  #unsubscribe: (() => void) | null = null;

  constructor(
    options: AssetProjectorOptions
  ) {
    super();
    this.#source = options.source;
    this.#eventStore = options.eventStore;
    this.#state = options.state;
    this.#backups = options.backups;
    this.#partFiles = options.partFiles;
    this.#logger = options.logger ?? silentLogger();
    this.#stateSave = new DeferredSave({
      save: () => this.#state.save(),
      queue: this.#queue,
      failure: "projection state not persisted",
      logger: this.#logger
    });
  }

  async load(): Promise<void> {
    this.#folds.clear();
    this.#paths.clear();
    this.#dirty.clear();

    const events = await this.#eventStore.reader.listFromCheckpoints({
      checkpointEventTypes: ASSET_CHECKPOINT_EVENT_TYPES,
      eventTypePrefix: ASSET_EVENT_PREFIX
    });
    const rewound = this.#state.rewind(
      new Map(events.map((event) => [event.assetId, event.eventId]))
    );
    if (rewound > 0) {
      this.#stateSave.touch();
      this.#logger
        .withMetadata({ assets: rewound })
        .warn("event log older than the projected files, which are written again");
    }
    for (const event of events) {
      this.#absorb(event);
    }
  }

  start(): void {
    this.#unsubscribe ??= this.#eventStore.subscribe(
      (event) => {
        const absorbed = this.#absorb(event);
        if (this.#alreadyProjected.delete(event.assetId)) {
          this.#markProjected(event.assetId);
        }
        if (absorbed !== null) {
          this.emit("changed", {
            assetId: event.assetId,
            eventType: absorbed.eventType,
            desired: this.desired(event.assetId)
          });
        }
        void this.flush(event.assetId);
      },
      { eventTypePrefix: ASSET_EVENT_PREFIX }
    );
  }

  async close(): Promise<void> {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.removeAllListeners();
    this.#retry.close();
    this.#stateSave.close();

    await this.flush();
  }

  projected(
    assetId: string
  ): AssetProjection | null {
    return this.#folds.get(assetId)?.projected ?? null;
  }

  * projections(): IterableIterator<{
    assetId: string;
    projection: AssetProjection;
  }> {
    for (const [assetId, fold] of this.#folds) {
      if (fold.projected !== null) {
        yield { assetId, projection: fold.projected };
      }
    }
  }

  desired(
    assetId: string
  ): AssetProjection | null {
    return this.#folds.get(assetId)?.desired ?? null;
  }

  * desiredProjections(): IterableIterator<{
    assetId: string;
    projection: AssetProjection;
  }> {
    for (const [assetId, fold] of this.#folds) {
      if (fold.desired !== null) {
        yield { assetId, projection: fold.desired };
      }
    }
  }

  assetAt(
    path: string
  ): string | null {
    return this.#paths.get(path) ?? null;
  }

  async read(
    assetId: string
  ): Promise<Uint8Array | null> {
    return this.#folds.get(assetId)?.read(this.#source) ?? null;
  }

  isWriting(
    path: string
  ): boolean {
    return this.#writing.has(path);
  }

  get pending(): number {
    return this.#dirty.size;
  }

  async appendProjected<TResult>(
    assetId: string,
    append: () => Promise<TResult>
  ): Promise<TResult> {
    this.#alreadyProjected.add(assetId);
    try {
      return await append();
    }
    finally {
      if (this.#alreadyProjected.delete(assetId) && this.#unsubscribe === null) {
        this.#logger
          .withMetadata({ assetId })
          .warn("asset appended as projected while the projector is stopped");
      }
    }
  }

  #markProjected(
    assetId: string
  ): void {
    const fold = this.#folds.get(assetId);
    if (fold === undefined) {
      return;
    }

    fold.settle();
    this.#dirty.delete(assetId);
    this.#state.advance(assetId, fold.desiredEventId);
    this.#stateSave.touch();
  }

  flush(
    assetId?: string
  ): Promise<void> {
    return this.#queue.run(async() => {
      if (assetId === undefined) {
        await this.#converge(this.#dirty);
        await this.#stateSave.flush();
      }
      else {
        await this.#converge([assetId]);
        this.#stateSave.schedule();
      }
    });
  }

  #absorb(
    event: EventStore.Event
  ): AssetEvent | null {
    const parsed = parseAssetEvent(event);
    if (!parsed.ok) {
      this.#reject(event, parsed.val);

      return null;
    }

    const assetEvent = parsed.val;
    const fold = this.#folds.get(event.assetId) ?? new AssetFold();

    this.#unindex(event.assetId, fold.desired);
    fold.apply(assetEvent, event.eventId);
    if (fold.desired !== null) {
      this.#paths.set(fold.desired.path, event.assetId);
    }
    if (event.eventId <= this.#state.checkpoint(event.assetId)) {
      fold.settle();
    }
    else {
      this.#dirty.add(event.assetId);
    }

    this.#folds.set(event.assetId, fold);

    return assetEvent;
  }

  #unindex(
    assetId: string,
    desired: AssetProjection | null
  ): void {
    if (desired !== null && this.#paths.get(desired.path) === assetId) {
      this.#paths.delete(desired.path);
    }
  }

  #reject(
    event: EventStore.Event,
    rejection: AssetEventRejection
  ): void {
    const log = this.#logger.withMetadata({
      assetId: event.assetId,
      eventId: event.eventId,
      eventType: event.eventType,
      reason: rejection.reason,
      detail: describeRejection(rejection)
    });

    if (rejection.reason === "foreign") {
      log.debug("unknown asset event skipped");

      return;
    }

    log.warn("asset event skipped");
  }

  async #converge(
    assetIds: Iterable<string>
  ): Promise<void> {
    for (const assetId of [...assetIds]) {
      if (this.#dirty.has(assetId)) {
        await this.#convergeAsset(assetId);
      }
    }
    if (this.#dirty.size === 0) {
      this.#retry.reset();
    }
  }

  async #convergeAsset(
    assetId: string
  ): Promise<void> {
    const fold = this.#folds.get(assetId);
    if (fold === undefined) {
      this.#dirty.delete(assetId);

      return;
    }

    const {
      projected,
      desired,
      desiredEventId
    } = fold;
    try {
      await this.#applyOperations(assetId, fold);
    }
    catch (error) {
      const { message: reason } = asError(error);
      this.#state.recordFailure(assetId, desiredEventId, reason);
      this.#stateSave.touch();
      this.#retry.schedule();
      this.#logger
        .withMetadata({ assetId, eventId: desiredEventId, reason })
        .error("asset projection failed");

      return;
    }

    fold.settle(desired);
    if (fold.settled) {
      this.#dirty.delete(assetId);
    }
    this.#state.advance(assetId, desiredEventId);
    this.#stateSave.touch();
    if (this.#logger.isLevelEnabled("debug")) {
      this.#logger
        .withMetadata({
          assetId,
          eventId: desiredEventId,
          path: desired?.path ?? projected?.path
        })
        .debug("asset projected");
    }
  }

  async #applyOperations(
    assetId: string,
    fold: AssetFold
  ): Promise<void> {
    const { projected, desired } = fold;
    const deleted = projected !== null && projected.path !== desired?.path ?
      projected.path :
      null;
    const written = desired !== null &&
      (deleted !== null || projected?.hash !== desired.hash) ?
      desired.path :
      null;
    const knownHashes = [projected?.hash, desired?.hash];
    for (const path of [written, deleted]) {
      if (path !== null) {
        await this.#preserveExternalEdit(assetId, path, knownHashes);
      }
    }

    if (written !== null) {
      await this.#write(written, () => this.#readContent(fold));
    }
    await this.#applyPartOperations(assetId, projected, desired);
    if (deleted !== null) {
      await this.#source.delete(deleted);
    }
  }

  async #applyPartOperations(
    assetId: string,
    projected: AssetProjection | null,
    desired: AssetProjection | null
  ): Promise<void> {
    const moved = projected !== null && projected.path !== desired?.path;
    const desiredParts = desired?.parts ?? new Map<string, AssetPartRef>();
    if (desired?.parts !== undefined) {
      const extension = this.#partFiles.extension(desired.kind);
      const held = new AssetPartContents(this.#eventStore.reader, assetId);
      for (const [partId, ref] of desiredParts) {
        if (
          extension === null ||
          (!moved && projected?.parts?.get(partId)?.hash === ref.hash)
        ) {
          continue;
        }

        const path = this.#partFiles.path(desired.path, extension, partId);
        await this.#preserveExternalEdit(assetId, path, [
          projected?.parts?.get(partId)?.hash,
          ref.hash
        ]);
        await this.#write(
          path,
          () => held.read(partId, ref.at)
        );
      }
    }
    if (projected?.parts === undefined) {
      return;
    }

    const extension = this.#partFiles.extension(projected.kind);
    if (extension === null) {
      return;
    }

    for (const [partId, ref] of projected.parts) {
      if (!moved && desiredParts.has(partId)) {
        continue;
      }

      const path = this.#partFiles.path(projected.path, extension, partId);
      await this.#preserveExternalEdit(assetId, path, [ref.hash]);
      await this.#source.delete(path);
    }
    if (moved) {
      await this.#source.deleteFolder(this.#partFiles.folder(projected.path));
    }
  }

  async #write(
    path: string,
    read: () => Promise<Uint8Array>
  ): Promise<void> {
    this.#writing.add(path);
    try {
      await this.#source.write(path, await read());
    }
    finally {
      this.#writing.delete(path);
    }
  }

  async #preserveExternalEdit(
    assetId: string,
    path: string,
    knownHashes: readonly (string | undefined)[]
  ): Promise<void> {
    let data: Uint8Array;
    try {
      data = await this.#source.read(path);
    }
    catch (error) {
      if (error instanceof AssetPathNotFoundError) {
        return;
      }

      throw error;
    }

    const hash = await sha256Hex(data);
    if (knownHashes.includes(hash)) {
      return;
    }

    await this.#backups.add(data, {
      assetId,
      path,
      reason: "external-edit"
    });
    this.#logger
      .withMetadata({ assetId, path, hash })
      .warn("external edit backed up before projection");
  }

  async #readContent(
    fold: AssetFold
  ): Promise<Uint8Array> {
    const data = await fold.borrow(this.#source);
    if (data === null) {
      throw new Error("asset content is neither held nor projected");
    }

    return data;
  }
}
