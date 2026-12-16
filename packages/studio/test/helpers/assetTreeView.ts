// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  MemoryStorageAdapter,
  NotificationQueue
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetKindSet } from "../../src/catalog/AssetKindSet.ts";
import type { CompanionLinks } from "../../src/catalog/CompanionChoice.ts";
import { BrowserState } from "../../src/browser/BrowserState.ts";
import { AssetTreeView } from "../../src/shell/assets/AssetTreeView.ts";
import type {
  KindFilterSource,
  OccupancySource
} from "../../src/shell/assets/AssetTreeViewOptions.ts";
import type { FakeTreeCatalog } from "./assetTree.ts";
import { recordErrors } from "./notifications.ts";

// CONSTANTS
export const MAP_RECORD: AssetRecordData = {
  id: "map-1",
  kind: "voxelmap",
  path: "maps/overworld.voxelmap.json"
};
export const MODEL_RECORD: AssetRecordData = {
  id: "model-1",
  kind: "voxelmodel",
  path: "maps/hero.voxelmodel.json"
};
export const MODEL_MAX_CONTENT_BYTES = 12 * 1024 * 1024;
export const CATALOG_MAX_CONTENT_BYTES = 16 * 1024 * 1024;
export const TREE_KINDS = new AssetKindSet({
  kinds: [
    {
      kind: "voxelmap",
      label: "Voxel map",
      extension: ".voxelmap.json",
      extensions: [".voxelmap.json"],
      companions: ["blockset"]
    },
    {
      kind: "blockset",
      label: "Blockset",
      extension: ".blockset.json",
      extensions: [".blockset.json"]
    },
    {
      kind: "voxelmodel",
      label: "Voxel model",
      extension: ".voxelmodel.json",
      extensions: [".voxelmodel.json"],
      convertsFrom: [".vox"],
      maxContentBytes: MODEL_MAX_CONTENT_BYTES
    },
    {
      kind: "pixelart",
      label: "Pixel art",
      extension: ".pixelart",
      extensions: [".pixelart"],
      convertsFrom: [".png"]
    }
  ],
  editors: [
    {
      package: "@jolly-pixel/editor.voxel-map",
      kinds: ["voxelmap"]
    },
    {
      package: "@jolly-pixel/editor.voxel-model",
      kinds: ["voxelmodel"]
    }
  ],
  maxContentBytes: CATALOG_MAX_CONTENT_BYTES
});

export interface TreeViewProbe {
  view: AssetTreeView;
  browserState: BrowserState;
  notifications: NotificationQueue;
  errors: string[];
  created: string[];
  revealed: string[];
  prompted: string[];
}

export interface TreeViewOptions {
  sharing?: boolean;
  picks?: Array<File | null>;
  kindFilter?: KindFilterSource;
  presence?: OccupancySource;
  acceptLargeFiles?: boolean;
  companionLinks?: CompanionLinks | null;
  browserState?: BrowserState;
}

export function treeView(
  catalog: FakeTreeCatalog,
  options: TreeViewOptions = {}
): TreeViewProbe {
  const {
    sharing = false,
    picks = [],
    kindFilter = null,
    presence = null,
    acceptLargeFiles = false,
    companionLinks = null,
    browserState = new BrowserState(new MemoryStorageAdapter())
  } = options;
  const notifications = new NotificationQueue();
  const errors: string[] = [];
  const created: string[] = [];
  const revealed: string[] = [];
  const prompted: string[] = [];
  const view = new AssetTreeView({
    catalog,
    kinds: TREE_KINDS,
    kindFilter,
    presence,
    browserState,
    prompts: {
      open: (assetId, place) => prompted.push(
        place === "tab" ? `open ${assetId}` : `open-window ${assetId}`
      ),
      rename: (nodeId) => prompted.push(`rename ${nodeId}`),
      share: sharing ?
        (asset) => prompted.push(`share ${asset.id}`) :
        null,
      confirmDelete: async() => {
        prompted.push("confirm delete");

        return null;
      },
      chooseCompanions: async(choice) => {
        for (const slot of choice.slots) {
          const candidates = slot.candidates.map((record) => record.id);
          prompted.push(`choose ${slot.entry.kind} ${candidates.join(",")}`);
        }

        return companionLinks;
      },
      confirmLargeFiles: async(files) => {
        prompted.push(`confirm large ${files.map((file) => file.name).join(",")}`);

        return acceptLargeFiles;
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
    view,
    browserState,
    notifications,
    errors,
    created,
    revealed,
    prompted
  };
}
