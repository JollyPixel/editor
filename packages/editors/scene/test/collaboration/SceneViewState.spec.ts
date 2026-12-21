// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { decodeSceneView } from "../../src/collaboration/SceneViewState.ts";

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
