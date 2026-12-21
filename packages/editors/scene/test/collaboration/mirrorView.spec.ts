// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  SceneDocument,
  type SceneChange
} from "@jolly-pixel/asset.scene/client";
import { PeerFollow } from "@jolly-pixel/editor.host";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import {
  decodeSceneView,
  mirrorView
} from "../../src/collaboration/mirrorView.ts";
import { GizmoSettings } from "../../src/features/viewport/transform/GizmoSettings.ts";
import { SelectionStore } from "../../src/state/SelectionStore.ts";
import { NO_EXPANDED_ACTORS } from "../helpers/expandedActors.ts";

describe("mirrorView", () => {
  test("selects the followed person's actor once the scene holds it", () => {
    const room = new FakeRoom();
    const document = new SceneDocument();
    const selection = new SelectionStore(document, NO_EXPANDED_ACTORS);
    const release = mirrorView({
      room,
      document,
      gizmo: new GizmoSettings(),
      selection
    });
    const theirs = new SceneDocument();
    const added: SceneChange[] = [];
    theirs.subscribe("change", (change) => added.push(change));
    const actorId = theirs.addActor({ name: "Door" });
    room.addPeer("client-7", {
      profile: { username: "Ada", peerId: "ada" },
      presence: {
        mirror: {
          mode: "translate",
          space: "world",
          selected: [actorId],
          focused: null
        }
      }
    });
    PeerFollow.page.personId = "ada";
    const skipped = [...selection.ids];

    for (const change of added) {
      document.applyRemote(change.command);
    }
    const taken = [...selection.ids];
    PeerFollow.page.personId = null;
    release();

    assert.deepEqual(skipped, []);
    assert.deepEqual(taken, [actorId]);
  });
});

describe("decodeSceneView", () => {
  test("reads a shared gizmo, selection and component focus", () => {
    const view = decodeSceneView({
      mode: "rotate",
      space: "local",
      selected: ["a", 4, "b"],
      focused: { ownerId: "a", componentId: "light" }
    });

    assert.deepEqual(view, {
      mode: "rotate",
      space: "local",
      selected: ["a", "b"],
      focused: { ownerId: "a", componentId: "light" }
    });
  });

  test("reads no focus from a broken one and refuses an unknown gizmo", () => {
    const unfocused = decodeSceneView({
      mode: "scale",
      space: "world",
      selected: [],
      focused: { ownerId: "a" }
    });
    const unknown = decodeSceneView({
      mode: "bend",
      space: "world",
      selected: []
    });

    assert.equal(unfocused?.focused, null);
    assert.equal(unknown, undefined);
    assert.equal(decodeSceneView(null), undefined);
  });
});
