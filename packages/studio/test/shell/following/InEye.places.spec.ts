// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { OPEN_ASSETS_KEY } from "@jolly-pixel/server";

// Import Internal Dependencies
import { inEyeFixture } from "../../helpers/inEye.ts";

describe("InEye places", () => {
  test("shows the section of the page they are on", () => {
    using watching = inEyeFixture();
    const { harness, studio, inEye } = watching;
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: {
        open: [],
        focused: null,
        place: "studio:settings",
        section: "project-game"
      }
    });

    inEye.start("bob");

    assert.deepEqual(studio.log, [
      "place studio:settings project-game"
    ]);
  });

  test("says when the editor they are in mirrors no view, once asked to look again", async() => {
    using watching = inEyeFixture();
    const { harness, studio, inEye } = watching;
    harness.addPeer("bob-1", { username: "Bob", peerId: "bob" }, {
      [OPEN_ASSETS_KEY]: { open: ["script-1"], focused: "script-1" }
    });

    inEye.start("bob");
    await Promise.resolve();
    const before = inEye.view?.status;
    studio.unsynced.add("script-1");
    inEye.refresh();

    assert.equal(before, null);
    assert.equal(inEye.view?.status, "view not synced in this editor");
    assert.deepEqual(studio.log, ["open script-1", "follow script-1 bob"]);
  });
});
