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

// Import Internal Dependencies
import {
  LAYERS_CHANGE,
  RUNTIME_OPTIONS_CHANGE
} from "../../src/project/StudioProjectSettings.ts";
import {
  disposeFrames,
  editorFrames,
  frame,
  FRAME_ORIGIN,
  postFrom,
  recordPosts,
  scope
} from "../helpers/editorFrames.ts";
import { sharedSections } from "../helpers/gameSettings.ts";
import {
  MAP_TAB,
  OTHER_TAB
} from "../helpers/editorTabs.ts";

afterEach(disposeFrames);

describe("EditorFrames broadcast", () => {
  test("posts the page appearance to loaded frames when it changes", async() => {
    const element = scope();
    editorFrames().show(MAP_TAB);
    const posted = recordPosts(frame());

    element.setAttribute("theme", "light");
    await setImmediate();

    assert.deepEqual(posted, [
      [
        {
          type: "jolly-appearance",
          appearance: { theme: "light", density: "comfortable" }
        },
        FRAME_ORIGIN
      ]
    ]);
  });

  test("launches with the shared project settings, then pushes each change", () => {
    const sections = sharedSections({
      render: ["World"],
      collision: []
    });
    editorFrames({ sharedSections: sections }).show(MAP_TAB);
    const posted = recordPosts(frame());

    postFrom(frame().contentWindow, { type: "jolly-ready" });
    const layers = {
      render: ["World", "UI"],
      collision: ["Players"]
    };
    Object.assign(sections, { layers });
    sections.dispatchEvent(new Event(LAYERS_CHANGE));
    const runtimeOptions = {
      voxelmap: { regions: "xy" }
    };
    Object.assign(sections, { runtimeOptions });
    sections.dispatchEvent(new Event(RUNTIME_OPTIONS_CHANGE));

    assert.deepEqual(
      parseLaunchMessage(posted[0]?.[0])?.project,
      {
        layers: { render: ["World"], collision: [] },
        runtimeOptions: {}
      }
    );
    assert.deepEqual(posted.slice(1), [{}, runtimeOptions].map((pushed) => [
      {
        type: "jolly-project",
        project: {
          layers,
          runtimeOptions: pushed
        }
      },
      FRAME_ORIGIN
    ]));
  });

  test("tells every frame, shown or hidden, that the session was renewed", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    frames.show(OTHER_TAB);
    const posted = [...document.querySelectorAll("iframe")].map(recordPosts);

    frames.notifySessionRenewed();

    const renewed = [{ type: "jolly-session-renewed" }, FRAME_ORIGIN];
    assert.deepEqual(posted, [[renewed], [renewed]]);
  });
});
