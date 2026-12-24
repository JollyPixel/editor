// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  EditorTabs,
  HOME_TAB_ID,
  type EditorTab,
  type EditorTabsOptions,
  type TabItem
} from "../../src/tabs/EditorTabs.ts";
import {
  disposeFrames,
  editorFrames
} from "./editorFrames.ts";

// CONSTANTS
export const MAP_TAB: EditorTab = {
  id: "map-1",
  editor: "voxel-map",
  label: "overworld.voxelmap.json",
  url: "/editors/voxel-map/?target=map-1"
};
export const MODEL_TAB: EditorTab = {
  id: "model-1",
  editor: "voxel-model",
  label: "model.voxelmodel.json",
  url: "/editors/voxel-model/?target=model-1"
};
export const OTHER_TAB: EditorTab = {
  id: "map-2",
  editor: "voxel-map",
  label: "cave.voxelmap.json",
  url: "/editors/voxel-map/?target=map-2"
};
export const PAGE_ID = "settings";

let current: EditorTabs | undefined;

export function tabSlots() {
  const slots = {
    strip: Object.assign(document.createElement("jolly-tabs"), {
      value: ""
    }),
    frames: document.createElement("div"),
    home: document.createElement("section"),
    homeTab: Object.assign(document.createElement("jolly-tab"), {
      value: HOME_TAB_ID
    })
  };
  document.body.append(slots.strip, slots.frames, slots.home);

  return slots;
}

export function tabItem(
  id: string
): TabItem {
  const item = [...document.querySelectorAll("jolly-tab")].find(
    (tab) => tab.value === id
  );
  assert.ok(item, `tab ${id}`);

  return item;
}

export function harness(
  options: Partial<EditorTabsOptions> = {}
) {
  const { strip, frames, home, homeTab } = tabSlots();
  const page = document.createElement("section");
  const tabs = new EditorTabs({
    strip,
    frames: editorFrames({ container: frames }),
    home,
    homeTab,
    pages: [
      {
        id: PAGE_ID,
        label: "Settings",
        icon: "settings",
        element: page
      }
    ],
    ...options
  });
  current = tabs;
  function frameIds(
    selector: string
  ): string[] {
    return Array.from(
      frames.querySelectorAll<HTMLIFrameElement>(selector),
      (frame) => new URL(frame.src).searchParams.get("target") ?? ""
    );
  }

  return {
    tabs,
    strip,
    home,
    homeTab,
    page,
    items: () => Array.from(strip.children, (item) => String(Reflect.get(item, "value"))),
    loaded: () => frameIds("iframe"),
    shown: () => frameIds("iframe:not([hidden])"),
    emit: (type: string, detail: object) => strip.dispatchEvent(new CustomEvent(type, { detail }))
  };
}

export function disposeHarness(): void {
  current?.dispose();
  current = undefined;
  disposeFrames();
}
