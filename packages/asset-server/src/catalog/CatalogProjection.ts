// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetId,
  AssetRecord,
  type AssetManifestData
} from "@jolly-pixel/asset";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { CatalogChange } from "./protocol.ts";
import {
  DependencyIndex,
  type ReadonlyDependencyIndex
} from "./DependencyIndex.ts";
import type {
  AssetProjectionChange,
  AssetProjector
} from "../storage/projection/AssetProjector.ts";
import type { AssetProjection } from "../storage/projection/applyProjection.ts";

export type CatalogProjectionEventMap = {
  changed: (
    change: CatalogChange
  ) => void;
};

export interface CatalogProjectionOptions {
  projector: AssetProjector;
}

export class CatalogProjection extends Emitter<
  CatalogProjectionEventMap
> {
  #projector: AssetProjector;
  #catalog = new AssetCatalog();
  #dependencies = new DependencyIndex();
  #following = false;
  #revision = 0;
  #reachRevision = 0;

  constructor(
    options: CatalogProjectionOptions
  ) {
    super();
    this.#projector = options.projector;
  }

  get catalog(): AssetCatalog {
    return this.#catalog;
  }

  get dependencies(): ReadonlyDependencyIndex {
    return this.#dependencies;
  }

  get size(): number {
    return this.#catalog.size;
  }

  get revision(): number {
    return this.#revision;
  }

  get reachRevision(): number {
    return this.#reachRevision;
  }

  load(): void {
    this.#revision++;
    this.#reachRevision++;
    this.#catalog = new AssetCatalog();
    this.#dependencies.clear();

    for (const data of this.#projector.desiredProjections()) {
      const { assetId, projection } = data;
      this.#upsert(
        assetId,
        projection
      );
    }
  }

  start(): void {
    if (!this.#following) {
      this.#following = true;
      this.#projector.on(
        "changed",
        this.#onProjected
      );
    }
  }

  close(): void {
    this.#following = false;
    this.#projector.off(
      "changed",
      this.#onProjected
    );
    this.removeAllListeners();
  }

  record(
    assetId: string
  ): AssetRecord | undefined {
    return this.#catalog.find(assetId);
  }

  snapshot(): AssetManifestData {
    return this.#catalog.toJSON();
  }

  reachableFrom(
    assetId: string
  ): Set<string> {
    if (this.record(assetId) === undefined) {
      return new Set();
    }

    const reachable = new Set([assetId]);
    for (const { id } of this.#dependencies.transitiveDependencies(assetId)) {
      if (this.record(id) !== undefined) {
        reachable.add(id);
      }
    }

    return reachable;
  }

  listDependents(
    assetId: string
  ): AssetRecord[] {
    return this.#dependencies
      .listDependents(assetId)
      .flatMap((dependentId) => this.record(dependentId) ?? []);
  }

  * unindexed(): IterableIterator<AssetRecord> {
    for (const record of this.#catalog) {
      if (!this.#dependencies.has(record.id.value)) {
        yield record;
      }
    }
  }

  readonly #onProjected = (
    change: AssetProjectionChange
  ): void => {
    const catalogChange = this.#fold(change);
    if (catalogChange !== null) {
      this.#revision++;
      this.emit(
        "changed",
        catalogChange
      );
    }
  };

  #fold(
    change: AssetProjectionChange
  ): CatalogChange | null {
    const { assetId, eventType, desired } = change;

    if (desired === null) {
      const id = new AssetId(assetId);
      if (!this.#catalog.has(id)) {
        return null;
      }

      this.#catalog.remove(id);
      this.#dependencies.delete(assetId);
      this.#reachRevision++;

      return {
        eventType,
        assetId,
        record: null
      };
    }

    const record = this.#upsert(
      assetId,
      desired
    );

    return {
      eventType,
      assetId,
      record: record.toJSON(),
      ...(this.#dependencies.has(assetId) ?
        { dependencies: this.#dependencies.listDependencies(assetId) } :
        {})
    };
  }

  #upsert(
    assetId: string,
    projection: AssetProjection
  ): AssetRecord {
    const record = new AssetRecord({
      id: new AssetId(assetId),
      kind: projection.kind,
      path: projection.path,
      revision: projection.revision ?? projection.hash
    });
    const known = this.#catalog.has(record.id);
    this.#catalog.set(record);
    const relinked = projection.dependencies !== undefined &&
      this.#dependencies.set(assetId, projection.dependencies);
    if (!known || relinked) {
      this.#reachRevision++;
    }

    return record;
  }
}
