// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import { Preferences } from "@jolly-pixel/preferences";
import {
  MemoryStorageAdapter,
  NotificationQueue,
  type StorageAdapter
} from "@jolly-pixel/ui";
import { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { SHELL_PREFERENCES } from "../../shared/preferences.ts";
import { EditorRegistry } from "../../src/editors/EditorRegistry.ts";
import { BrowserState } from "../../src/browser/BrowserState.ts";
import type { StudioCatalog } from "../../src/catalog/StudioCatalog.ts";
import {
  StudioSession,
  type StudioSessionOptions
} from "../../src/shell/StudioSession.ts";
import { STUDIO_PAGES } from "../../src/shell/studioPages.ts";
import { idleShare } from "./catalogShare.ts";
import { createHomeTab } from "./editorTabs.ts";
import { sharedSections } from "./gameSettings.ts";

// CONSTANTS
export const MAP_RECORD: AssetRecordData = {
  id: "map-1",
  kind: "voxelmap",
  path: "maps/overworld.voxelmap.json"
};
export const CAVE_RECORD: AssetRecordData = {
  id: "map-2",
  kind: "voxelmap",
  path: "maps/cave.voxelmap.json"
};
export const MODEL_RECORD: AssetRecordData = {
  id: "model-1",
  kind: "voxelmodel",
  path: "models/model.voxelmodel.json"
};
export const TEXTURE_RECORD: AssetRecordData = {
  id: "texture-1",
  kind: "texture",
  path: "textures/block.png"
};

export class FakeCatalog implements StudioCatalog {
  records = new Map<string, AssetRecordData>();
  #listeners = new Set<() => void>();

  constructor(
    records: Iterable<AssetRecordData>
  ) {
    for (const record of records) {
      this.records.set(record.id, record);
    }
  }

  get listening(): number {
    return this.#listeners.size;
  }

  record(
    assetId: string
  ): AssetRecordData | undefined {
    return this.records.get(assetId);
  }

  on(
    _event: "change",
    listener: () => void
  ): void {
    this.#listeners.add(listener);
  }

  off(
    _event: "change",
    listener: () => void
  ): void {
    this.#listeners.delete(listener);
  }

  change(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }
}

let current: StudioSession | undefined;

export function session(
  catalog: FakeCatalog,
  storage: StorageAdapter = new MemoryStorageAdapter(),
  cap?: number,
  extra: Partial<StudioSessionOptions> = {}
): StudioSession {
  const strip = Object.assign(document.createElement("jolly-tabs"), {
    value: ""
  });
  const frames = document.createElement("div");
  const home = document.createElement("section");
  const pages = STUDIO_PAGES.map((page) => {
    return {
      id: page.id,
      label: page.label,
      icon: page.icon,
      restored: page.restored,
      element: document.createElement("section")
    };
  });
  document.body.append(strip, frames, home, ...pages.map((page) => page.element));
  current = new StudioSession({
    catalog,
    share: idleShare(),
    notifications: new NotificationQueue(),
    user: {
      identity: null,
      preferences: new Preferences(),
      renewal: null,
      project: null,
      sharedSections: sharedSections()
    },
    scopes: new PreferenceScopes(SHELL_PREFERENCES, []),
    launchOrigin: "http://localhost",
    slots: {
      strip,
      frames,
      home,
      homeTab: createHomeTab(),
      pages
    },
    cap,
    browserState: new BrowserState(storage),
    ...extra,
    editors: new EditorRegistry({ maxContentBytes: 1024 })
      .registerKind({
        kind: "voxelmap",
        label: "Voxel map",
        extension: ".voxelmap.json",
        convertsFrom: [],
        extensions: [".voxelmap.json"],
        companions: [],
        parts: []
      })
      .registerEditor({
        name: "voxel-map",
        package: "@jolly-pixel/editor.voxel-map",
        kinds: ["voxelmap"]
      })
      .registerEditor({
        name: "voxel-model",
        package: "@jolly-pixel/editor.voxel-model",
        kinds: ["voxelmodel"]
      })
      .registerEditor({
        name: "scene",
        package: "@jolly-pixel/editor.scene",
        kinds: ["scene"]
      })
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
