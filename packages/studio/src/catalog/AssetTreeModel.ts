// Import Third-party Dependencies
import type {
  AssetRecordData,
  AssetReferenceData
} from "@jolly-pixel/asset";
import type {
  IconName,
  JollyReparentDetail,
  TreeNode
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetCompanions } from "./AssetCompanions.ts";
import { AssetDeletion } from "./AssetDeletion.ts";
import type { AssetOccupancy } from "./AssetOccupancy.ts";
import { AssetPath } from "./AssetPath.ts";
import { AssetPathTakenError } from "./errors/AssetPathTakenError.ts";

// CONSTANTS
const kFolderNodePrefix = "folder:";
const kAssetNodePrefix = "asset:";
const kFolderIcon: IconName = "folder";
const kCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base"
});

export interface AssetFolderData {
  type: "folder";
  path: AssetPath;
}

export interface AssetLeafData {
  type: "asset";
  id: string;
  kind: string;
  path: AssetPath;
}

export type AssetNodeData = AssetFolderData | AssetLeafData;

export type AssetTreeNode = TreeNode<AssetNodeData>;

export interface AssetKindRules {
  kindIcon(kind: string): IconName | undefined;
  kindDetail(kind: string): string | undefined;
  nameAsset(
    kind: string,
    path: AssetPath,
    name: string
  ): AssetPath;
}

export interface AssetDependencies {
  listDependencies(assetId: string): readonly AssetReferenceData[];
  listDependents(assetId: string): readonly string[];
}

export interface AssetTreeOptions {
  kindRules?: AssetKindRules;
  /**
   * Shows only the assets of this kind, their companions, and the folders on
   * their paths. Folder relocations and deletions cover every asset under them.
   */
  kind?: string | null;
  dependencies?: AssetDependencies;
  folders?: Iterable<AssetPath>;
}

export interface AssetRename {
  assetId: string;
  to: string;
}

export interface AssetRelocation {
  nodeId: string;
  type: AssetNodeData["type"];
  from: AssetPath;
  to: AssetPath;
  renames: AssetRename[];
}

export type AssetDropTarget = Pick<JollyReparentDetail, "targetId" | "where">;

export interface AssetTreeOverlay {
  labels: ReadonlyMap<string, string>;
  rows: ReadonlyMap<string, readonly AssetTreeNode[]>;
  occupancy: AssetOccupancy;
}

interface AssetLeaf {
  asset: AssetLeafData;
  node: AssetTreeNode;
}

export function folderNodeId(
  path: AssetPath
): string {
  return `${kFolderNodePrefix}${path}`;
}

export function assetNodeId(
  assetId: string
): string {
  return `${kAssetNodePrefix}${assetId}`;
}

export class AssetTreeModel {
  static readonly EMPTY = new AssetTreeModel([]);

  readonly nodes: AssetTreeNode[];

  #index = new Map<string, AssetTreeNode>();
  #assets = new Map<string, AssetLeafData>();
  #companions: AssetCompanions;
  #dependencies: AssetDependencies | undefined;
  #kindRules: AssetKindRules | undefined;

  constructor(
    records: Iterable<AssetRecordData>,
    options: AssetTreeOptions = {}
  ) {
    this.nodes = [];
    this.#kindRules = options.kindRules;
    for (const record of records) {
      this.#assets.set(record.id, {
        type: "asset",
        id: record.id,
        kind: record.kind,
        path: AssetPath.parse(record.path)
      });
    }
    const dependencies = options.dependencies;
    this.#dependencies = dependencies;
    this.#companions = dependencies === undefined ?
      AssetCompanions.EMPTY :
      AssetCompanions.pair(
        this.#assets.values(),
        (assetId) => dependencies.listDependencies(assetId)
      );

    const leaves = new Map<string, AssetLeaf>();
    for (const asset of this.#assets.values()) {
      const kinds = [asset.kind, this.#ownerLeaf(asset.id)?.kind];
      if (!options.kind || kinds.includes(options.kind)) {
        leaves.set(asset.id, {
          asset,
          node: {
            id: assetNodeId(asset.id),
            label: asset.path.name,
            icon: options.kindRules?.kindIcon(asset.kind),
            detail: options.kindRules?.kindDetail(asset.kind),
            renamable: true,
            data: asset
          }
        });
      }
    }
    for (const { asset, node } of leaves.values()) {
      const ownerId = this.#companions.findOwner(asset.id);
      const owner = ownerId === undefined ?
        undefined :
        leaves.get(ownerId)?.node;
      if (owner === undefined) {
        this.#add(this.#folderAt(asset.path.parent), node);
      }
      else {
        owner.collapsible = false;
        this.#add(owner.children ??= [], node);
      }
    }
    for (const folder of options.folders ?? []) {
      this.#folderAt(folder);
    }
    sortNodes(this.nodes);
  }

  node(
    nodeId: string
  ): AssetTreeNode | undefined {
    return this.#index.get(nodeId);
  }

  has(
    nodeId: string
  ): boolean {
    return this.#index.has(nodeId);
  }

  * folders(): IterableIterator<AssetPath> {
    for (const { data } of this.#index.values()) {
      if (data?.type === "folder") {
        yield data.path;
      }
    }
  }

  vacantFolder(
    parent: AssetPath,
    name: string
  ): AssetPath {
    return this.#vacant(
      parent.child(name),
      (index) => parent.child(`${name} ${index}`)
    );
  }

  vacantCopy(
    path: AssetPath
  ): AssetPath {
    return this.#vacant(
      path,
      (index) => path.withName(`${path.stem}-${index}${path.extension}`)
    );
  }

  listCompanions(
    ownerId: string
  ): AssetLeafData[] {
    return this.#companions
      .listCompanions(ownerId)
      .flatMap((assetId) => this.#assets.get(assetId) ?? []);
  }

  planDeletion(
    nodeIds: Iterable<string>
  ): AssetDeletion {
    const targets = [...nodeIds].flatMap(
      (nodeId) => this.#index.get(nodeId)?.data ?? []
    );
    const assets = new Map<string, AssetLeafData>();
    for (const target of targets) {
      for (const asset of this.#assetsUnder(target)) {
        assets.set(asset.id, asset);
      }
    }
    const companions = new Map<string, AssetLeafData>();
    for (const target of targets) {
      if (target.type !== "asset") {
        continue;
      }
      for (const companion of this.listCompanions(target.id)) {
        if (!assets.has(companion.id)) {
          companions.set(companion.id, companion);
        }
      }
    }

    return new AssetDeletion({
      targets,
      assets: [...assets.values()],
      companions: [...companions.values()],
      dependents: this.#collectDependents(assets.values()),
      dependentsWithCompanions: this.#collectDependents([
        ...assets.values(),
        ...companions.values()
      ])
    });
  }

  planRename(
    nodeId: string,
    name: string
  ): AssetRelocation | null {
    const data = this.#index.get(nodeId)?.data;
    if (data === undefined) {
      return null;
    }

    const to = data.type === "asset" ?
      this.#renamed(data, name) :
      data.path.withName(name);
    if (to.equals(data.path)) {
      return null;
    }

    const relocation = this.#relocate(nodeId, data, to);
    this.#assertVacant([relocation]);

    return relocation;
  }

  dropFolder(
    drop: AssetDropTarget
  ): AssetPath | null {
    const data = this.#index.get(drop.targetId)?.data;
    if (data === undefined) {
      return null;
    }
    if (drop.where === "inside") {
      return data.type === "folder" ? data.path : null;
    }

    return data.path.parent;
  }

  acceptsDrop(
    detail: JollyReparentDetail
  ): boolean {
    const folder = this.dropFolder(detail);

    return folder !== null &&
      this.#movedData(detail.movedIds).some(
        ([, data]) => this.#canMove(data, folder)
      );
  }

  planMoves(
    detail: JollyReparentDetail
  ): AssetRelocation[] {
    const folder = this.dropFolder(detail);
    if (folder === null) {
      return [];
    }

    const relocations = this.#movedData(detail.movedIds)
      .filter(([, data]) => this.#canMove(data, folder))
      .map(([nodeId, data]) => this.#relocate(
        nodeId,
        data,
        data.path.moveUnder(folder)
      ));
    this.#assertVacant(relocations);

    return relocations;
  }

  present(
    overlay: AssetTreeOverlay
  ): AssetTreeNode[] {
    return overlay.labels.size === 0 &&
      overlay.rows.size === 0 &&
      overlay.occupancy.isEmpty ?
      this.nodes :
      decorate(this.nodes, folderNodeId(AssetPath.ROOT), overlay);
  }

  #movedData(
    movedIds: readonly string[]
  ): Array<[string, AssetNodeData]> {
    const moved: Array<[string, AssetNodeData]> = [];
    for (const nodeId of movedIds) {
      const data = this.#index.get(nodeId)?.data;
      if (data !== undefined) {
        moved.push([nodeId, data]);
      }
    }

    const movedAssets = new Set(moved.flatMap(
      ([, data]) => (data.type === "asset" ? [data.id] : [])
    ));

    return moved.filter(([, data]) => {
      if (data.type === "asset") {
        const owner = this.#companions.findOwner(data.id);
        if (owner !== undefined && movedAssets.has(owner)) {
          return false;
        }
      }

      return !moved.some(
        ([, other]) => other.type === "folder" && data.path.isUnder(other.path)
      );
    });
  }

  #canMove(
    data: AssetNodeData,
    folder: AssetPath
  ): boolean {
    if (data.path.parent.equals(folder)) {
      return false;
    }

    return data.type === "asset" ||
      !(folder.equals(data.path) || folder.isUnder(data.path));
  }

  #relocate(
    nodeId: string,
    data: AssetNodeData,
    to: AssetPath
  ): AssetRelocation {
    const renames = this.#assetsUnder(data).map((asset) => {
      return {
        assetId: asset.id,
        to: asset.path.rebase(data.path, to).toString()
      };
    });
    if (data.type === "asset") {
      for (const companion of this.listCompanions(data.id)) {
        renames.push({
          assetId: companion.id,
          to: to.withName(`${to.stem}${companion.path.extension}`).toString()
        });
      }
    }

    return {
      nodeId,
      type: data.type,
      from: data.path,
      to,
      renames
    };
  }

  #renamed(
    asset: AssetLeafData,
    name: string
  ): AssetPath {
    return this.#kindRules?.nameAsset(asset.kind, asset.path, name) ??
      asset.path.withNameKeepingExtension(name);
  }

  #ownerLeaf(
    assetId: string
  ): AssetLeafData | undefined {
    const ownerId = this.#companions.findOwner(assetId);

    return ownerId === undefined ? undefined : this.#assets.get(ownerId);
  }

  #assertVacant(
    relocations: readonly AssetRelocation[]
  ): void {
    const renames = relocations.flatMap((relocation) => relocation.renames);
    const moving = new Set(renames.map((rename) => rename.assetId));
    const taken = new Set(
      [...this.#assets.values()]
        .filter((asset) => !moving.has(asset.id))
        .map((asset) => asset.path.toString())
    );
    for (const rename of renames) {
      if (taken.has(rename.to)) {
        throw new AssetPathTakenError(rename.to);
      }
      taken.add(rename.to);
    }
  }

  #vacant(
    wanted: AssetPath,
    numbered: (index: number) => AssetPath
  ): AssetPath {
    let path = wanted;
    for (let index = 2; this.#isTaken(path); index++) {
      path = numbered(index);
    }

    return path;
  }

  #isTaken(
    path: AssetPath
  ): boolean {
    return this.#index.has(folderNodeId(path)) ||
      [...this.#assets.values()].some(
        (asset) => asset.path.equals(path) || asset.path.isUnder(path)
      );
  }

  #assetsUnder(
    data: AssetNodeData
  ): AssetLeafData[] {
    if (data.type === "asset") {
      return [data];
    }

    return [...this.#assets.values()].filter(
      (asset) => asset.path.isUnder(data.path)
    );
  }

  #collectDependents(
    assets: Iterable<AssetLeafData>
  ): string[] {
    const deleted = new Set([...assets].map((asset) => asset.id));
    const dependents = new Set<string>();
    for (const assetId of deleted) {
      for (const dependentId of this.#dependencies?.listDependents(assetId) ?? []) {
        const dependent = this.#assets.get(dependentId);
        if (dependent !== undefined && !deleted.has(dependentId)) {
          dependents.add(dependent.path.toString());
        }
      }
    }

    return [...dependents].sort();
  }

  #folderAt(
    path: AssetPath
  ): AssetTreeNode[] {
    if (path.isRoot) {
      return this.nodes;
    }

    const id = folderNodeId(path);
    const known = this.#index.get(id);
    if (known?.children !== undefined) {
      return known.children;
    }

    const children: AssetTreeNode[] = [];
    this.#add(this.#folderAt(path.parent), {
      id,
      label: path.name,
      icon: kFolderIcon,
      renamable: true,
      children,
      data: {
        type: "folder",
        path
      }
    });

    return children;
  }

  #add(
    siblings: AssetTreeNode[],
    node: AssetTreeNode
  ): void {
    siblings.push(node);
    this.#index.set(node.id, node);
  }
}

function decorate(
  nodes: AssetTreeNode[],
  folderId: string,
  overlay: AssetTreeOverlay
): AssetTreeNode[] {
  const decorated = nodes.map((node) => {
    const label = overlay.labels.get(node.id) ?? node.label;
    const badges = node.data?.type === "asset" ?
      overlay.occupancy.badges(node.data.id) :
      [];

    return {
      ...node,
      label,
      ...(badges.length === 0 ? {} : { badges }),
      ...(node.children === undefined ? {} : {
        children: decorate(node.children, node.id, overlay)
      })
    };
  });
  const rows = overlay.rows.get(folderId);

  return rows === undefined ?
    decorated :
    [...decorated, ...rows].sort(compareAssetNodes);
}

function sortNodes(
  nodes: AssetTreeNode[]
): void {
  nodes.sort(compareAssetNodes);
  for (const node of nodes) {
    if (node.children !== undefined) {
      sortNodes(node.children);
    }
  }
}

function compareAssetNodes(
  left: AssetTreeNode,
  right: AssetTreeNode
): number {
  const leftFolder = left.data?.type === "folder";
  const rightFolder = right.data?.type === "folder";
  if (leftFolder !== rightFolder) {
    return leftFolder ? -1 : 1;
  }

  return kCollator.compare(
    left.label,
    right.label
  );
}
