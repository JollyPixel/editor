// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  decodeSceneView,
  mirrorView
} from "#src/collaboration/mirrorView.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

describe("mirrorView", () => {
  test("takes the followed person's gizmo, and selects their actor once the scene holds it", () => {
    const room = new FakeRoom();
    const { document, gizmo, selection } = createSceneEditing();
    const release = mirrorView({ room, document, gizmo, selection });
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: {
        mirror: { mode: "rotate", space: "local", selected: ["door"], focused: null }
      }
    });

    PeerFollow.page.personId = "ada";
    assert.deepEqual([gizmo.mode, gizmo.space, selection.ids], ["rotate", "local", []]);

    document.addActor({ id: "door", name: "Door" });
    assert.deepEqual(selection.ids, ["door"]);

    PeerFollow.page.personId = null;
    assert.deepEqual([gizmo.mode, gizmo.space, selection.ids], ["translate", "world", []]);
    release();
  });
});

describe("decodeSceneView", () => {
  const kView = {
    mode: "rotate",
    space: "local",
    selected: ["a", "b"],
    focused: { ownerId: "a", componentId: "light" }
  };

  test("reads a shared gizmo, selection and component focus, dropping what is broken", () => {
    assert.deepEqual(decodeSceneView({ ...kView, selected: ["a", 4, "b"] }), kView);
    assert.deepEqual(decodeSceneView({ ...kView, focused: { ownerId: "a" } }), { ...kView, focused: null });
  });

  test("refuses a view without a known gizmo or a selection", () => {
    for (const broken of [
      null,
      { ...kView, mode: "bend" },
      { ...kView, space: "up" },
      { ...kView, selected: "a" }
    ]) {
      assert.equal(decodeSceneView(broken), undefined, JSON.stringify(broken));
    }
  });
});
