// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { BrowserState } from "../../src/browser/BrowserState.ts";
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import type { AssetTreeNode } from "../../src/catalog/AssetTreeModel.ts";
import type { CompanionLinks } from "../../src/catalog/CompanionChoice.ts";
import { AssetTreeView } from "../../src/shell/assets/AssetTreeView.ts";
import type {
  AssetDropQuestions,
  KindFilterSource,
  OccupancySource
} from "../../src/shell/assets/AssetTreeViewOptions.ts";
import {
  kindEntry,
  kindSet,
  record
} from "./assets.ts";
import { FakeTreeCatalog } from "./assetTree.ts";
import {
  notificationQueue,
  recordErrors
} from "./notifications.ts";

// CONSTANTS
export const MAP_RECORD = record("map-1", "voxelmap", "maps/overworld.voxelmap.json");
export const MODEL_RECORD = record("model-1", "voxelmodel", "maps/hero.voxelmodel.json");
export const MODEL_MAX_CONTENT_BYTES = 12 * 1024 * 1024;
export const TREE_KINDS = kindSet([
  kindEntry("voxelmap", "Voxel map", [".voxelmap.json"], {
    companions: ["blockset"]
  }),
  kindEntry("blockset", "Blockset", [".blockset.json"]),
  kindEntry("voxelmodel", "Voxel model", [".voxelmodel.json"], {
    convertsFrom: [".vox"],
    maxContentBytes: MODEL_MAX_CONTENT_BYTES
  }),
  kindEntry("pixelart", "Pixel art", [".pixelart"], {
    convertsFrom: [".png"]
  })
], {
  "voxel-map": ["voxelmap"],
  "voxel-model": ["voxelmodel"]
}, 16 * 1024 * 1024);

export interface TreeViewOptions {
  records?: AssetRecordData[];
  folders?: string[];
  edges?: Record<string, string[]>;
  sharing?: boolean;
  picks?: Array<File | null>;
  kindFilter?: KindFilterSource;
  presence?: OccupancySource;
  acceptLargeFiles?: boolean;
  companionLinks?: CompanionLinks | null;
  copies?: readonly string[] | null;
  browserState?: BrowserState;
}

export function treeView(
  options: TreeViewOptions = {}
) {
  const {
    records = [MAP_RECORD],
    folders = ["maps"],
    sharing = false,
    picks = [],
    companionLinks = null,
    copies = null,
    browserState = new BrowserState(new MemoryStorageAdapter())
  } = options;
  const catalog = new FakeTreeCatalog(records, folders, options.edges);
  const notifications = notificationQueue();
  const errors: string[] = [];
  const created: string[] = [];
  const revealed: string[] = [];
  const prompted: string[] = [];
  const view = new AssetTreeView({
    catalog,
    kinds: TREE_KINDS,
    kindFilter: options.kindFilter ?? null,
    presence: options.presence ?? null,
    browserState,
    prompts: {
      open: (assetId, place) => prompted.push(`open ${assetId} in a ${place}`),
      rename: (nodeId) => prompted.push(`rename ${nodeId}`),
      share: sharing ?
        (asset) => prompted.push(`share ${asset.id}`) :
        null,
      confirmDelete: async(deletion) => {
        prompted.push(`delete ${deletion.assets.map(({ id }) => id).join(",")}`);

        return { companions: false };
      },
      chooseCompanions: async(choice) => {
        for (const slot of choice.slots) {
          const candidates = slot.candidates.map(({ id }) => id);
          prompted.push(`choose ${slot.entry.kind} ${candidates.join(",")}`);
        }

        return companionLinks;
      },
      chooseCopies: async(asset, companions) => {
        prompted.push(`copy ${asset.id} with ${companions.map(({ id }) => id).join(",")}`);

        return copies;
      },
      confirmLargeFiles: async(files) => {
        prompted.push(`confirm large ${files.map((file) => file.name).join(",")}`);

        return options.acceptLargeFiles ?? false;
      },
      pickFile: async(accept) => {
        prompted.push(`pick ${accept.join(",")}`);

        return picks.shift() ?? null;
      }
    },
    notifications: recordErrors(notifications, errors),
    onChange: () => undefined,
    onCreated: (nodeId) => created.push(nodeId),
    onRevealed: (nodeId) => revealed.push(nodeId)
  });

  return {
    catalog,
    view,
    browserState,
    notifications,
    errors,
    created,
    revealed,
    prompted,
    node: (nodeId: string) => findNode(view.nodes, nodeId),
    pending: () => pendingRows(view.nodes),
    expanded: () => [...view.expansion.expandedIds].sort(),
    paths: () => Array.from(catalog.records(), ({ path }) => path).sort(),
    applyChange(): void {
      catalog.change();
      view.refresh();
    },
    showKind(
      kind: string
    ): void {
      view.filter(kind);
      view.refresh();
    },
    drop: (
      files: File[],
      conversion: AssetDropQuestions["conversion"] = async() => null
    ) => view.importFiles(AssetPath.parse("maps"), files, {
      conversion,
      conflicts: async() => null
    })
  };
}

function findNode(
  nodes: readonly AssetTreeNode[],
  nodeId: string
): AssetTreeNode | undefined {
  for (const node of nodes) {
    const found = node.id === nodeId ? node : findNode(node.children ?? [], nodeId);
    if (found !== undefined) {
      return found;
    }
  }

  return undefined;
}

function pendingRows(
  nodes: readonly AssetTreeNode[],
  folder = ""
): string[] {
  return nodes.flatMap((node) => (
    node.pending === undefined ?
      pendingRows(node.children ?? [], `${folder}${node.label}/`) :
      [`${folder}${node.label}: ${node.pending}`]
  ));
}
