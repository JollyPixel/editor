// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  CATALOG_PLAN,
  CatalogRejectedError,
  type CatalogBatchReport,
  type CatalogCreateOptions,
  type CatalogDuplicateOptions,
  type CatalogRename,
  type CatalogReplaceOptions,
  type ImportPlan,
  type ImportReport,
  type ReplaceReport
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  AssetTreeModel,
  type AssetDependencies,
  type AssetTreeNode
} from "../../src/catalog/AssetTreeModel.ts";
import type {
  AssetTreeCatalog,
  AssetTreeCatalogEvent
} from "../../src/shell/assets/AssetTreeViewOptions.ts";
import { record } from "./assets.ts";

export const TREE_RECORDS: AssetRecordData[] = [
  record("tex-b", "pixelart", "textures/b.pixelart"),
  record("map-1", "voxelmap", "maps/overworld.voxelmap.json"),
  record("readme", "binary", "README.bin"),
  record("tex-a", "pixelart", "textures/A.pixelart"),
  record("tex-nested", "pixelart", "textures/blocks/stone.pixelart"),
  record("map-2", "voxelmap", "maps/cave.voxelmap.json")
];
export const COMPANION_RECORDS: AssetRecordData[] = [
  record("map-overworld", "voxelmap", "maps/overworld.voxelmap.json"),
  record("blockset-overworld", "blockset", "maps/overworld.blockset.json"),
  record("map-cave", "voxelmap", "maps/cave.voxelmap.json"),
  record("model-hero", "voxelmodel", "models/hero.voxelmodel.json"),
  record("texture-hero", "pixelart", "models/hero.pixelart"),
  record("notes-hero", "binary", "models/hero.bin")
];
export const COMPANION_EDGES: Record<string, string[]> = {
  "map-overworld": ["blockset-overworld"],
  "map-cave": ["blockset-overworld"],
  "model-hero": ["texture-hero"]
};

export function shape(
  nodes: AssetTreeNode[]
): unknown[] {
  return nodes.map((node) => (
    node.children === undefined ?
      node.label :
      [node.label, shape(node.children)]
  ));
}

export function createDependencies(
  edges: Record<string, string[]>
): AssetDependencies {
  return {
    listDependencies: (assetId) => (edges[assetId] ?? []).map((id) => {
      return {
        id,
        kind: "any"
      };
    }),
    listDependents: (assetId) => Object.keys(edges).filter(
      (dependentId) => edges[dependentId].includes(assetId)
    )
  };
}

export function createCompanionModel(
  records: AssetRecordData[] = COMPANION_RECORDS,
  edges: Record<string, string[]> = COMPANION_EDGES
): AssetTreeModel {
  return new AssetTreeModel(records, {
    dependencies: createDependencies(edges)
  });
}

export class FakeTreeCatalog implements AssetTreeCatalog {
  readonly dependencies: AssetDependencies;
  readonly createOptions: CatalogCreateOptions[] = [];
  readonly duplicated: string[][] = [];
  readonly byId: Map<string, AssetRecordData>;
  readonly folderPaths: Set<string>;
  failure: string | null = null;
  echoBeforeReply = false;
  readonly replaced: Array<{ assetId: string; content: string; from?: string; }> = [];

  #held: Promise<void> = Promise.resolve();
  #staged: Array<() => void> = [];
  #events = new EventTarget();
  #refused = new Set<string>();

  constructor(
    records: readonly AssetRecordData[],
    folders: Iterable<string> = [],
    edges: Record<string, string[]> = {}
  ) {
    this.dependencies = createDependencies(edges);
    this.byId = new Map(records.map((stored) => [stored.id, stored]));
    this.folderPaths = new Set(folders);
  }

  records(): Iterable<AssetRecordData> {
    return this.byId.values();
  }

  folders(): Iterable<string> {
    return this.folderPaths;
  }

  record(
    assetId: string
  ): AssetRecordData | undefined {
    return this.byId.get(assetId);
  }

  on(
    event: AssetTreeCatalogEvent,
    listener: () => void
  ): void {
    this.#events.addEventListener(event, listener);
  }

  off(
    event: AssetTreeCatalogEvent,
    listener: () => void
  ): void {
    this.#events.removeEventListener(event, listener);
  }

  can(
    command: string
  ): boolean {
    return !this.#refused.has(command);
  }

  refuse(
    ...commands: string[]
  ): void {
    this.#refused = new Set(commands);
    this.#events.dispatchEvent(new Event("rights"));
  }

  change(): void {
    for (const apply of this.#staged.splice(0)) {
      apply();
    }
    this.#events.dispatchEvent(new Event("change"));
  }

  hold(): () => void {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.#held = promise;

    return resolve;
  }

  #refuseOnFailure(): void {
    if (this.failure !== null) {
      throw new Error(this.failure);
    }
  }

  async create(
    path: string,
    _content: Uint8Array | null,
    options: CatalogCreateOptions = {}
  ): Promise<string> {
    const id = `created-${this.createOptions.push(options)}`;
    if (options.from !== undefined) {
      options.onProgress?.("converting");
    }
    await this.#held;
    this.#refuseOnFailure();
    options.onProgress?.("writing");
    this.#staged.push(
      () => this.byId.set(id, record(id, options.kind ?? "binary", path))
    );
    if (this.echoBeforeReply) {
      this.change();
    }

    return id;
  }

  async duplicate(
    assetId: string,
    path: string,
    options: CatalogDuplicateOptions = {}
  ): Promise<string> {
    this.#refuseOnFailure();
    const id = `copy-of-${assetId}`;
    this.duplicated.push([assetId, path, ...options.companions ?? []]);
    this.#staged.push(
      () => this.byId.set(id, record(id, this.byId.get(assetId)?.kind ?? "binary", path))
    );

    return id;
  }

  async renameMany(
    renames: Iterable<CatalogRename>
  ): Promise<CatalogBatchReport> {
    this.#refuseOnFailure();
    const applied = [...renames];
    this.#staged.push(() => {
      for (const { assetId, to } of applied) {
        const kind = this.byId.get(assetId)?.kind ?? "binary";
        this.byId.set(assetId, record(assetId, kind, to));
      }
    });

    return { applied: applied.length };
  }

  async removeMany(
    assetIds: Iterable<string>
  ): Promise<CatalogBatchReport> {
    const removed = [...assetIds];
    this.#staged.push(() => {
      for (const assetId of removed) {
        this.byId.delete(assetId);
      }
    });

    return { applied: removed.length };
  }

  async createFolder(
    path: string
  ): Promise<string> {
    this.#staged.push(() => this.folderPaths.add(path));

    return path;
  }

  async moveFolder(
    from: string,
    to: string
  ): Promise<string> {
    this.#staged.push(() => {
      for (const folder of [...this.folderPaths]) {
        if (folder === from || folder.startsWith(`${from}/`)) {
          this.folderPaths.delete(folder);
          this.folderPaths.add(to + folder.slice(from.length));
        }
      }
    });

    return to;
  }

  async removeFolder(
    path: string
  ): Promise<void> {
    this.#staged.push(() => this.folderPaths.delete(path));
  }

  async exportArchive(): Promise<Uint8Array> {
    return new Uint8Array();
  }

  async read(): Promise<Uint8Array> {
    return new Uint8Array();
  }

  async planImport(): Promise<ImportPlan> {
    throw new CatalogRejectedError("not an asset archive", CATALOG_PLAN);
  }

  async importArchive(): Promise<ImportReport> {
    throw new Error("not an asset archive");
  }

  async replace(
    assetId: string,
    content: Uint8Array,
    options: CatalogReplaceOptions = {}
  ): Promise<ReplaceReport> {
    this.#refuseOnFailure();
    this.replaced.push({
      assetId,
      content: new TextDecoder().decode(content),
      from: options.from
    });

    return { replaced: true };
  }
}
