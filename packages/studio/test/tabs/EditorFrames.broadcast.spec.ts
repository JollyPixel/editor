// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { parseLaunchMessage } from "@jolly-pixel/editor.host";
import {
  definePreferences,
  Preferences
} from "@jolly-pixel/preferences";
import { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { SHELL_PREFERENCES } from "../../shared/preferences.ts";
import {
  LAYERS_CHANGE,
  RUNTIME_OPTIONS_CHANGE
} from "../../src/project/StudioProjectSettings.ts";
import type { EditorFramesOptions } from "../../src/tabs/EditorFrames.ts";
import {
  disposeFrames,
  editorFrames,
  launchFrame,
  postFrom,
  postFromFrame,
  recordPosts
} from "../helpers/editorFrames.ts";
import {
  MAP_TAB,
  MODEL_TAB
} from "../helpers/editorTabs.ts";
import { sharedSections } from "../helpers/gameSettings.ts";
import { notificationQueue } from "../helpers/notifications.ts";

// CONSTANTS
const kMapScope = flagScope("voxel-map");
const kModelScope = flagScope("voxel-model");
const kPixelArtScope = flagScope("pixel-art");

function flagScope(
  name: string
) {
  return definePreferences({
    name,
    label: name,
    fields: {
      flag: {
        type: "boolean",
        label: "Flag",
        default: false
      }
    }
  });
}

function openMapAndModel(
  options: Partial<EditorFramesOptions> = {}
) {
  const frames = editorFrames({
    scopes: new PreferenceScopes(SHELL_PREFERENCES, [
      {
        name: "voxel-map",
        scopes: [kMapScope],
        shared: [kPixelArtScope]
      },
      {
        name: "voxel-model",
        scopes: [kModelScope],
        shared: [kPixelArtScope]
      }
    ]),
    ...options
  });
  frames.show(MAP_TAB);
  frames.show(MODEL_TAB);
  const [map, model] = Array.from(
    document.querySelectorAll("iframe"),
    ({ contentWindow }) => contentWindow
  );

  return {
    frames,
    map,
    model,
    mapPosts: recordPosts(map),
    modelPosts: recordPosts(model)
  };
}

afterEach(disposeFrames);

describe("EditorFrames broadcast", () => {
  test("posts the page appearance to loaded frames when it changes", async() => {
    const scope = document.createElement("jolly-scope");
    scope.setAttribute("density", "comfortable");
    document.body.append(scope);
    editorFrames().show(MAP_TAB);
    const posted = recordPosts();

    scope.setAttribute("theme", "light");
    await setImmediate();

    assert.deepEqual(posted, [
      {
        type: "jolly-appearance",
        appearance: { theme: "light", density: "comfortable" }
      }
    ]);
  });

  test("launches with the shared project settings, then pushes each change", () => {
    const sections = sharedSections({
      render: ["World"],
      collision: []
    });
    editorFrames({ sharedSections: sections }).show(MAP_TAB);
    const posted = recordPosts();
    const layers = {
      render: ["World", "UI"],
      collision: ["Players"]
    };
    const runtimeOptions = {
      voxelmap: { regions: "xy" }
    };

    launchFrame();
    Object.assign(sections, { layers });
    sections.dispatchEvent(new Event(LAYERS_CHANGE));
    Object.assign(sections, { runtimeOptions });
    sections.dispatchEvent(new Event(RUNTIME_OPTIONS_CHANGE));

    const [launch, ...pushed] = posted;
    assert.deepEqual(parseLaunchMessage(launch)?.project, {
      layers: { render: ["World"], collision: [] },
      runtimeOptions: {}
    });
    assert.deepEqual(pushed, [
      { type: "jolly-project", project: { layers, runtimeOptions: {} } },
      { type: "jolly-project", project: { layers, runtimeOptions } }
    ]);
  });

  test("tells every frame, shown or hidden, that the session was renewed", () => {
    const { frames, mapPosts, modelPosts } = openMapAndModel();

    frames.notifySessionRenewed();

    const renewed = [{ type: "jolly-session-renewed" }];
    assert.deepEqual([mapPosts, modelPosts], [renewed, renewed]);
  });

  test("launches a hidden frame as hidden, and tells a launched one each change", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    frames.show(null);
    const posted = recordPosts();

    launchFrame();
    frames.show(MAP_TAB);
    frames.show(null);
    frames.show(null);

    const [launch, ...changes] = posted;
    assert.equal(parseLaunchMessage(launch)?.visible, false);
    assert.deepEqual(changes, [
      { type: "jolly-visibility", visible: true },
      { type: "jolly-visibility", visible: false }
    ]);
  });
});

describe("EditorFrames preference scopes", () => {
  test("launches a frame with the host scopes and its editor's own and shared scopes", () => {
    const on = { flag: true };
    const runtime = { stats: false };
    const { map, model, mapPosts, modelPosts } = openMapAndModel({
      preferences: new Preferences({
        overrides: [
          ["runtime", runtime],
          ["studio", { theme: "light" }],
          ["voxel-map", on],
          ["voxel-model", on],
          ["pixel-art", on]
        ]
      })
    });

    postFrom(map, { type: "jolly-ready" });
    postFrom(model, { type: "jolly-ready" });

    assert.deepEqual(
      [mapPosts, modelPosts].map(([launch]) => parseLaunchMessage(launch)?.preferences),
      [
        { runtime, "voxel-map": on, "pixel-art": on },
        { runtime, "voxel-model": on, "pixel-art": on }
      ]
    );
  });

  test("pushes a change only to the frames whose editor reads its scope", () => {
    const preferences = new Preferences();
    const { mapPosts, modelPosts } = openMapAndModel({ preferences });

    preferences.assign(kMapScope, "flag", true);
    preferences.assign(kPixelArtScope, "flag", true);

    const [own, shared] = ["voxel-map", "pixel-art"].map((scope) => {
      return {
        type: "jolly-preferences",
        scope,
        overrides: { flag: true }
      };
    });
    assert.deepEqual(mapPosts, [own, shared]);
    assert.deepEqual(modelPosts, [shared]);
  });

  test("drops a frame's update-preferences for a scope its editor does not read", () => {
    const received: unknown[] = [];
    const { map } = openMapAndModel({
      onShellCommand: (command) => received.push(command)
    });
    const updates = ["voxel-model", "studio", "voxel-map"].map((scope) => {
      return {
        type: "jolly-update-preferences",
        scope,
        patch: {}
      };
    });

    for (const update of updates) {
      postFrom(map, update);
    }

    assert.deepEqual(received, [updates[2]]);
  });
});

describe("EditorFrames notifications", () => {
  test("names a frame's notifications by its tab, and keeps only its errors once removed", () => {
    const notifications = notificationQueue();
    const routed: unknown[] = [];
    const frames = editorFrames({
      notifications,
      onShellCommand: (command) => routed.push(command)
    });
    frames.show(MAP_TAB);
    function chips(): string[] {
      return notifications.entries.map(({ source, tone, title }) => `${source} ${tone} ${title}`);
    }

    for (const [id, tone] of [["1", "loading"], ["2", "loading"], ["3", "error"]]) {
      postFromFrame({
        type: "jolly-notification",
        id,
        notification: { tone, title: `Task ${id}`, source: "spoof" }
      });
    }
    postFromFrame({
      type: "jolly-notification-update",
      id: "1",
      patch: { tone: "success", title: "Replaced", source: "spoof" }
    });

    assert.deepEqual(chips().sort(), [
      `${MAP_TAB.label} error Task 3`,
      `${MAP_TAB.label} loading Task 2`,
      `${MAP_TAB.label} success Replaced`
    ]);
    frames.remove(MAP_TAB.id);
    assert.ok(chips().includes(`${MAP_TAB.label} error Task 3`));
    assert.ok(!chips().includes(`${MAP_TAB.label} loading Task 2`));
    assert.deepEqual(routed, []);
  });

  test("dismisses a loading notification when its frame asks, or when the frames close", () => {
    const notifications = notificationQueue();
    const frames = editorFrames({ notifications });
    frames.show(MAP_TAB);
    for (const id of ["1", "2"]) {
      postFromFrame({
        type: "jolly-notification",
        id,
        notification: { tone: "loading", title: `Task ${id}` }
      });
    }

    postFromFrame({ type: "jolly-notification-dismiss", id: "1" });
    assert.deepEqual(notifications.entries.map(({ title }) => title), ["Task 2"]);
    frames.dispose();

    assert.deepEqual(notifications.entries, []);
  });
});
