// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  BrowserState,
  COLLAPSED_FOLDERS_STORAGE_KEY,
  TABS_STORAGE_KEY
} from "../../src/browser/BrowserState.ts";
import { FileDownload } from "../../src/browser/FileDownload.ts";
import { TextZoom } from "../../src/shell/TextZoom.ts";
import { SavedTabs } from "../../src/tabs/SavedTabs.ts";

function snapshot(
  state: BrowserState
) {
  return {
    assetKind: state.assetKind,
    settingsSection: state.settingsSection,
    docsPage: state.docsPage,
    docsZoom: state.docsZoom.percent,
    readmeZoom: state.readmeZoom.percent,
    exportTarget: state.exportTarget,
    exportAssets: state.exportAssets,
    collapsedFolders: [...state.collapsedFolders]
  };
}

describe("BrowserState", () => {
  test("reads back what another state saved, each field keeping its own", () => {
    const storage = new MemoryStorageAdapter();
    assert.deepEqual(snapshot(new BrowserState(storage)), {
      assetKind: "",
      settingsSection: "",
      docsPage: "",
      docsZoom: 100,
      readmeZoom: 100,
      exportTarget: "",
      exportAssets: "reachable",
      collapsedFolders: []
    });

    Object.assign(new BrowserState(storage), {
      assetKind: "voxelmap",
      settingsSection: "loop",
      docsPage: "ecs",
      docsZoom: TextZoom.parse("130"),
      readmeZoom: TextZoom.parse("80"),
      exportTarget: "web",
      exportAssets: "all",
      collapsedFolders: new Set(["maps"])
    });

    assert.deepEqual(snapshot(new BrowserState(storage)), {
      assetKind: "voxelmap",
      settingsSection: "loop",
      docsPage: "ecs",
      docsZoom: 130,
      readmeZoom: 80,
      exportTarget: "web",
      exportAssets: "all",
      collapsedFolders: ["maps"]
    });
  });

  test("collapses no folder and restores no tab when what it stored is unreadable", () => {
    for (const text of ["{", "{\"ids\":true}", "[1]"]) {
      const storage = new MemoryStorageAdapter();
      storage.set(COLLAPSED_FOLDERS_STORAGE_KEY, text);
      storage.set(TABS_STORAGE_KEY, text);
      const state = new BrowserState(storage);

      assert.equal(state.collapsedFolders.size, 0, text);
      assert.equal(state.tabs, SavedTabs.EMPTY, text);
    }
  });
});

describe("FileDownload.renamed", () => {
  test("keeps its extension once, and the server's file name when the name is blank", () => {
    const download = new FileDownload(new Blob(["zip"]), "Quest-game.zip");

    for (const [name, fileName] of [
      ["Quest v2", "Quest v2.zip"],
      [" quest.ZIP ", "quest.zip"],
      ["builds/quest:final", "builds-quest-final.zip"],
      ["  ", "Quest-game.zip"],
      [" .zip ", "Quest-game.zip"]
    ]) {
      const renamed = download.renamed(name);

      assert.equal(renamed.fileName, fileName);
      assert.equal(renamed.blob, download.blob);
    }
    assert.equal(new FileDownload(download.blob, ".env").renamed("notes").fileName, "notes");
    assert.equal(new FileDownload(download.blob, "LICENSE").renamed("notes").fileName, "notes");
  });
});
