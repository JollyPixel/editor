// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  disposeSession,
  FakeCatalog,
  MAP_RECORD,
  session
} from "../helpers/studioSession.ts";

function postFromFrame(
  data: unknown
): void {
  window.dispatchEvent(new MessageEvent("message", {
    source: document.querySelector("iframe")?.contentWindow ?? null,
    origin: "http://localhost",
    data
  }));
}

afterEach(disposeSession);

describe("StudioSession following", () => {
  test("tells a ready editor that mirrors no view from one that does", async() => {
    let changes = 0;
    const studio = session(new FakeCatalog([MAP_RECORD]), undefined, undefined, {
      onViewSyncChange: () => {
        changes++;
      }
    });
    await studio.openAsset("map-1");

    const booting = studio.tabs.viewUnsynced("map-1");
    postFromFrame({ type: "jolly-editor-state", state: "ready" });
    const ready = studio.tabs.viewUnsynced("map-1");
    postFromFrame({ type: "jolly-view-mirrored", mirrored: true });
    const mirrored = studio.tabs.viewUnsynced("map-1");
    postFromFrame({ type: "jolly-view-mirrored", mirrored: false });

    assert.deepEqual([booting, ready, mirrored], [false, true, false]);
    assert.equal(studio.tabs.viewUnsynced("map-1"), true);
    assert.equal(changes, 3);
  });

  test("passes on the person an editor asks to watch in-eye", async() => {
    const asked: string[] = [];
    const studio = session(new FakeCatalog([MAP_RECORD]), undefined, undefined, {
      onInEyeRequest: (personId) => asked.push(personId)
    });
    await studio.openAsset("map-1");

    postFromFrame({ type: "jolly-in-eye", personId: "bob" });

    assert.deepEqual(asked, ["bob"]);
  });
});
