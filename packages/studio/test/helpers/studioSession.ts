// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  MemoryStorageAdapter,
  type StorageAdapter
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { BrowserState } from "../../src/browser/BrowserState.ts";
import { EditorRegistry } from "../../src/editors/EditorRegistry.ts";
import { STUDIO_PAGES } from "../../src/shell/studioPages.ts";
import {
  StudioSession,
  type StudioSessionOptions,
  type StudioSessionUser
} from "../../src/shell/StudioSession.ts";
import { record } from "./assets.ts";
import { FakeTreeCatalog } from "./assetTree.ts";
import { frameDefaults } from "./editorFrames.ts";
import { tabSlots } from "./editorTabs.ts";

// CONSTANTS
export const SESSION_RECORDS: readonly AssetRecordData[] = [
  record("map-1", "voxelmap", "maps/overworld.voxelmap.json"),
  record("map-2", "voxelmap", "maps/cave.voxelmap.json"),
  record("model-1", "voxelmodel", "models/model.voxelmodel.json"),
  record("scene-1", "scene", "levels/arena.scene.json"),
  record("texture-1", "texture", "textures/block.png")
];

export interface SessionOptions extends Partial<Omit<StudioSessionOptions, "user">> {
  storage?: StorageAdapter;
  user?: Partial<StudioSessionUser>;
}

let current: StudioSession | undefined;

export function session(
  options: SessionOptions = {}
): StudioSession {
  const {
    storage = new MemoryStorageAdapter(),
    user,
    ...rest
  } = options;
  const { preferences, sharedSections, socket, ...defaults } = frameDefaults();
  const pages = STUDIO_PAGES.map((page) => {
    return {
      ...page,
      element: document.createElement("section")
    };
  });
  const editors = new EditorRegistry({ maxContentBytes: 1024 })
    .registerKind({
      kind: "voxelmap",
      label: "Voxel map",
      extension: ".voxelmap.json",
      convertsFrom: [],
      extensions: [".voxelmap.json"],
      companions: [],
      parts: []
    });
  for (const [name, kind] of [
    ["voxel-map", "voxelmap"],
    ["voxel-model", "voxelmodel"],
    ["scene", "scene"]
  ]) {
    editors.registerEditor({
      name,
      package: `@jolly-pixel/editor.${name}`,
      kinds: [kind]
    });
  }
  current = new StudioSession({
    ...defaults,
    catalog: new FakeTreeCatalog(SESSION_RECORDS),
    user: {
      identity: null,
      socket,
      preferences,
      renewal: null,
      project: null,
      sharedSections,
      ...user
    },
    slots: {
      ...tabSlots(),
      pages
    },
    browserState: new BrowserState(storage),
    editors,
    ...rest
  });

  return current;
}

export function frameTargets(): string[] {
  return [...document.querySelectorAll("iframe")].map(
    (frame) => new URL(frame.src).searchParams.get("target") ?? ""
  );
}

export function disposeSession(): void {
  current?.dispose();
  current = undefined;
  document.body.replaceChildren();
}
