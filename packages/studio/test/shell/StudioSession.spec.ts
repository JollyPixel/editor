// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { parseLaunchMessage } from "@jolly-pixel/editor.host";
import { RUNTIME_PREFERENCES } from "@jolly-pixel/editor.host/preferences";
import { Preferences } from "@jolly-pixel/preferences";
import { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { HOME_TAB_ID } from "../../src/tabs/EditorTabs.ts";
import { record } from "../helpers/assets.ts";
import { FakeTreeCatalog } from "../helpers/assetTree.ts";
import {
  frame,
  launchFrame,
  postFromFrame,
  recordPosts
} from "../helpers/editorFrames.ts";
import { tabItem } from "../helpers/editorTabs.ts";
import {
  disposeSession,
  frameTargets,
  session,
  SESSION_RECORDS
} from "../helpers/studioSession.ts";

function unload(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

afterEach(disposeSession);

describe("StudioSession", () => {
  test("opens an asset in its editor, labelled without its extension", async() => {
    const studio = session();

    assert.equal(await studio.openAsset("map-1"), true);

    assert.partialDeepStrictEqual(studio.tabs.list(), [
      {
        id: "map-1",
        label: "overworld",
        tooltip: "maps/overworld.voxelmap.json"
      }
    ]);
    assert.equal(frame().title, "overworld");
    assert.ok(frame().src.endsWith("/editors/voxel-map/?target=map-1"));
  });

  test("does not open an unknown asset or a kind without editor", async() => {
    const studio = session();

    for (const assetId of ["missing", "texture-1"]) {
      assert.equal(await studio.openAsset(assetId), false, assetId);
      assert.equal(studio.canOpen(assetId), false, assetId);
    }
    assert.deepEqual(studio.tabs.ids(), []);
  });

  test("follows and reports catalog renames and deletions until disposed", async() => {
    const catalog = new FakeTreeCatalog(SESSION_RECORDS);
    const labels: string[][] = [];
    const studio = session({
      catalog,
      onTabsChange: () => labels.push(studio.tabs.list().map((tab) => tab.label))
    });
    await studio.openAsset("map-1");

    catalog.byId.set("map-1", record("map-1", "voxelmap", "maps/plains.voxelmap.json"));
    catalog.change();
    assert.equal(frame().title, "plains");
    assert.equal(studio.tabs.list()[0].tooltip, "maps/plains.voxelmap.json");
    catalog.byId.delete("map-1");
    catalog.change();
    assert.deepEqual(labels.slice(0, 3), [["overworld"], ["plains"], []]);

    studio.dispose();
    labels.length = 0;
    catalog.change();
    assert.deepEqual(labels, []);
  });

  test("opens the target of an editor's open-asset command, handing it the reveal", async() => {
    const studio = session();
    await studio.openAsset("map-1");
    const posted = recordPosts();
    studio.tabs.focus(HOME_TAB_ID);

    postFromFrame({
      type: "jolly-open-asset",
      target: "map-1",
      reveal: "object:spawn"
    });
    await Promise.resolve();
    launchFrame();

    assert.equal(studio.tabs.active, "map-1");
    assert.equal(parseLaunchMessage(posted[0])?.reveal, "object:spawn");
  });

  test("reloads the tabs of a rebuilt editor only", async() => {
    const studio = session();
    await studio.openAsset("map-1");
    await studio.openAsset("map-2");
    await studio.openAsset("model-1");
    const model = document.querySelector("iframe[src*='model-1']");

    studio.reloadEditor("voxel-map");

    assert.deepEqual(frameTargets(), ["model-1"]);
    assert.equal(frame(), model);
  });

  test("hands an editor's console and in-eye commands to the shell", async() => {
    const asked: string[] = [];
    const studio = session({
      console: {
        toggle: () => asked.push("console")
      },
      onInEyeRequest: (personId) => asked.push(personId)
    });
    await studio.openAsset("map-1");

    postFromFrame({ type: "jolly-toggle-console" });
    postFromFrame({ type: "jolly-in-eye", personId: "bob" });

    assert.deepEqual(asked, ["console", "bob"]);
  });

  test("renews the session on an editor's session-refused command, then tells the frames", async() => {
    let renewals = 0;
    let renewed: (() => void) | undefined;
    const studio = session({
      user: {
        renewal: {
          async renew() {
            renewals++;
            renewed?.();
          },
          onRenewed(listener) {
            renewed = listener;

            return () => undefined;
          }
        }
      }
    });
    await studio.openAsset("map-1");
    const posted = recordPosts();

    postFromFrame({ type: "jolly-session-refused" });

    assert.equal(renewals, 1);
    assert.deepEqual(posted, [{ type: "jolly-session-renewed" }]);
  });

  test("marks the tab of an editor's unsaved command and asks before unloading until it closes", async() => {
    const studio = session();
    await studio.openAsset("map-1");

    for (const unsaved of [true, false, true]) {
      postFromFrame({ type: "jolly-unsaved", unsaved });

      assert.equal(tabItem("map-1").modified, unsaved);
      assert.equal(unload(), unsaved);
    }
    studio.tabs.close("map-1");
    assert.equal(unload(), false);
  });

  test("follows the editor state a frame reports, and whether it mirrors its view", async() => {
    let changes = 0;
    const studio = session({
      onViewSyncChange: () => changes++
    });
    await studio.openAsset("map-1");
    assert.equal(studio.tabs.viewUnsynced("map-1"), false);

    for (const [message, status, unsynced] of [
      [{ type: "jolly-editor-state", state: "ready" }, "idle", true],
      [{ type: "jolly-view-mirrored", mirrored: true }, "idle", false],
      [{ type: "jolly-view-mirrored", mirrored: false }, "idle", true],
      [{ type: "jolly-editor-state", state: "switching" }, "busy", false],
      [{ type: "jolly-editor-state", state: "failed" }, "failed", false]
    ] as const) {
      postFromFrame(message);

      assert.equal(tabItem("map-1").status, status);
      assert.equal(studio.tabs.viewUnsynced("map-1"), unsynced);
    }
    assert.equal(changes, 5);
  });

  test("applies update-preferences and resends its overrides after a refused patch", async() => {
    const preferences = new Preferences();
    const studio = session({
      user: { preferences },
      scopes: new PreferenceScopes({
        scopes: [],
        common: [RUNTIME_PREFERENCES]
      }, [])
    });
    await studio.openAsset("map-1");
    const posted = recordPosts();

    for (const [scope, patch] of [
      ["runtime", { stats: false }],
      ["runtime", { stats: true, viewHelper: "off" }],
      ["missing", { stats: true }]
    ] as const) {
      postFromFrame({ type: "jolly-update-preferences", scope, patch });
    }

    const shared = {
      type: "jolly-preferences",
      scope: "runtime",
      overrides: { stats: false }
    };
    assert.deepEqual(preferences.overrides("runtime"), { stats: false });
    assert.deepEqual(posted, [shared, shared]);
  });
});
