// Import Third-party Dependencies
import type {
  AssetRecordData,
  AssetReferenceData
} from "@jolly-pixel/asset";
import {
  CATALOG_PLAN,
  CatalogRejectedError,
  type CatalogBatchReport,
  type CatalogCreateOptions,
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

export const TREE_RECORDS: AssetRecordData[] = [
  {
    id: "tex-b",
    kind: "pixelart",
    path: "textures/b.pixelart"
  },
  {
    id: "map-1",
    kind: "voxelmap",
    path: "maps/overworld.voxelmap.json"
  },
  {
    id: "readme",
    kind: "binary",
    path: "README.bin"
  },
  {
    id: "tex-a",
    kind: "pixelart",
    path: "textures/A.pixelart"
  },
  {
    id: "tex-nested",
    kind: "pixelart",
    path: "textures/blocks/stone.pixelart"
  },
  {
    id: "map-2",
    kind: "voxelmap",
    path: "maps/cave.voxelmap.json"
  }
];

export const COMPANION_RECORDS: AssetRecordData[] = [
  {
    id: "map-overworld",
    kind: "voxelmap",
    path: "maps/overworld.voxelmap.json"
  },
  {
    id: "blockset-overworld",
    kind: "blockset",
    path: "maps/overworld.blockset.json"
  },
  {
    id: "map-cave",
    kind: "voxelmap",
    path: "maps/cave.voxelmap.json"
  },
  {
    id: "model-hero",
    kind: "voxelmodel",
    path: "models/hero.voxelmodel.json"
  },
  {
    id: "texture-hero",
    kind: "pixelart",
    path: "models/hero.pixelart"
  },
  {
    id: "notes-hero",
    kind: "binary",
    path: "models/hero.bin"
  }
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
    listDependencies: (assetId) => (edges[assetId] ?? []).map(
      (id): AssetReferenceData => {
        return {
          id,
          kind: "any"
        };
      }
    ),
    listDependents: (assetId) => Object.keys(edges).filter(
      (dependentId) => edges[dependentId]?.includes(assetId)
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

export function pendingRows(
  nodes: readonly AssetTreeNode[],
  folder = ""
): string[] {
  return nodes.flatMap((node) => (
    node.pending === undefined ?
      pendingRows(node.children ?? [], `${folder}${node.label}/`) :
      [`${folder}${node.label}: ${node.pending}`]
  ));
}

export function findNode(
  nodes: readonly AssetTreeNode[],
  nodeId: string
): AssetTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === nodeId) {
      return node;
    }

    const found = findNode(node.children ?? [], nodeId);
    if (found !== undefined) {
      return found;
    }
  }

  return undefined;
}

export function findLabel(
  nodes: readonly AssetTreeNode[],
  nodeId: string
): string | undefined {
  return findNode(nodes, nodeId)?.label;
}

export class FakeTreeCatalog implements AssetTreeCatalog {
  readonly dependencies: AssetDependencies;
  readonly createOptions: CatalogCreateOptions[] = [];
  readonly byId = new Map<string, AssetRecordData>();
  readonly folderPaths: Set<string>;
  failure: string | null = null;
  echoBeforeReply = false;
  readonly replaced: Array<{ assetId: string; content: string; from?: string; }> = [];
  #created = 0;
  #held: Promise<void> = Promise.resolve();
  #staged: Array<() => void> = [];
  #listeners = new Map<AssetTreeCatalogEvent, Set<() => void>>();
  #refused = new Set<string>();

  constructor(
    records: Iterable<AssetRecordData>,
    folders: Iterable<string> = [],
    edges: Record<string, string[]> = {}
  ) {
    this.dependencies = createDependencies(edges);
    for (const record of records) {
      this.byId.set(record.id, record);
    }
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
    const listeners = this.#listeners.get(event) ?? new Set();
    listeners.add(listener);
    this.#listeners.set(event, listeners);
  }

  off(
    event: AssetTreeCatalogEvent,
    listener: () => void
  ): void {
    this.#listeners.get(event)?.delete(listener);
  }

  can(
    command: string
  ): boolean {
    return !this.#refused.has(command);
  }

  refuse(
    ...commands: string[]
  ): void {
    for (const command of commands) {
      this.#refused.add(command);
    }
    for (const listener of this.#listeners.get("rights") ?? []) {
      listener();
    }
  }

  change(): void {
    for (const apply of this.#staged.splice(0)) {
      apply();
    }
    for (const listener of this.#listeners.get("change") ?? []) {
      listener();
    }
  }

  hold(): () => void {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.#held = promise;

    return resolve;
  }

  async create(
    path: string,
    _content: Uint8Array | null,
    options: CatalogCreateOptions = {}
  ): Promise<string> {
    this.createOptions.push(options);
    if (options.from !== undefined) {
      options.onProgress?.("converting");
    }
    await this.#held;
    if (this.failure !== null) {
      throw new Error(this.failure);
    }

    options.onProgress?.("writing");
    const id = `created-${++this.#created}`;
    this.#staged.push(() => this.byId.set(id, {
      id,
      kind: options.kind ?? "binary",
      path
    }));
    if (this.echoBeforeReply) {
      this.change();
    }

    return id;
  }

  async renameMany(
    renames: Iterable<CatalogRename>
  ): Promise<CatalogBatchReport> {
    if (this.failure !== null) {
      return {
        applied: 0,
        failure: this.failure
      };
    }

    const applied = [...renames];
    this.#staged.push(() => {
      for (const { assetId, to } of applied) {
        const record = this.byId.get(assetId);
        if (record !== undefined) {
          this.byId.set(assetId, {
            ...record,
            path: to
          });
        }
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
    if (this.failure !== null) {
      throw new Error(this.failure);
    }
    this.replaced.push({
      assetId,
      content: new TextDecoder().decode(content),
      from: options.from
    });

    return { replaced: true };
  }
}
