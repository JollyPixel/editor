// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { parseLaunchMessage } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import {
  disposeFrames,
  editorFrames,
  frame,
  FRAME_ORIGIN,
  postFrom,
  recordPosts
} from "../helpers/editorFrames.ts";
import { MAP_TAB } from "../helpers/editorTabs.ts";

afterEach(disposeFrames);

describe("EditorFrames visibility", () => {
  test("tells a launched frame when its tab is hidden or shown again", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    postFrom(frame().contentWindow, { type: "jolly-ready" });
    const posted = recordPosts(frame());

    frames.show(null);
    frames.show(null);
    frames.show(MAP_TAB);

    assert.deepEqual(posted, [
      [{ type: "jolly-visibility", visible: false }, FRAME_ORIGIN],
      [{ type: "jolly-visibility", visible: true }, FRAME_ORIGIN]
    ]);
  });

  test("launches a frame whose tab was hidden before it was ready as hidden", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    frames.show(null);
    const posted = recordPosts(frame());

    postFrom(frame().contentWindow, { type: "jolly-ready" });

    assert.equal(parseLaunchMessage(posted[0]?.[0])?.visible, false);
  });
});
