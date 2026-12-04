// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ComponentChange,
  OverrideChange
} from "#src/index.ts";
import {
  actor,
  component
} from "../helpers/scene.ts";
import {
  HISTORY_SCOPE,
  historyScene
} from "../helpers/sceneHistory.ts";

describe("scene history with peers", () => {
  test("refuses to undo an actor added before a peer edited its component", () => {
    const { document, history } = historyScene();
    history.record(HISTORY_SCOPE, null, () => document.addActor({
      id: "D",
      name: "D",
      components: [component("d1", { intensity: 1 })]
    }));

    document.applyRemote({ action: "component-changed", id: "d1", data: { intensity: 4 } }, "peer");

    assert.equal(history.undo(HISTORY_SCOPE), false);
    assert.equal(document.tree.has("D"), true);
  });

  test("refuses to undo an actor added before a peer put a child under it", () => {
    const { document, history } = historyScene();
    history.record(HISTORY_SCOPE, null, () => document.addActor({ id: "D", name: "D" }));

    document.applyRemote({ action: "node-added", nodes: [actor("E", { parentId: "D" })] }, "peer");

    assert.equal(history.undo(HISTORY_SCOPE), false);
    assert.equal(document.tree.has("D"), true);
  });

  test("undoes one component field while keeping a peer's edit of another", () => {
    const { document, history } = historyScene();
    history.record(HISTORY_SCOPE, null, () => document.changeComponent("light", new ComponentChange({
      data: { intensity: 3 }
    })));

    document.applyRemote({ action: "component-changed", id: "light", data: { color: "#ff0000" } }, "peer");

    assert.ok(history.undo(HISTORY_SCOPE));
    assert.deepEqual(document.tree.component("light")?.data, {
      intensity: 1,
      color: "#ff0000"
    });
  });

  test("undoes one override field while keeping a peer's override of another", () => {
    const { document, history } = historyScene();
    history.record(HISTORY_SCOPE, null, () => document.override(OverrideChange.actor({
      id: "P",
      path: "door",
      set: { visible: false }
    })));

    document.applyRemote({
      action: "actor-overridden",
      id: "P",
      path: "door",
      set: { name: "Peer door" }
    }, "peer");

    assert.ok(history.undo(HISTORY_SCOPE));
    assert.deepEqual(document.tree.actor("P")?.overrides?.actors?.door, { name: "Peer door" });
  });

  test("refuses to undo an override a peer rewrote", () => {
    const { document, history } = historyScene();
    history.record(HISTORY_SCOPE, null, () => document.override(OverrideChange.actor({
      id: "P",
      path: "window",
      set: { name: "Mine" }
    })));

    document.applyRemote({
      action: "actor-overridden",
      id: "P",
      path: "window",
      set: { name: "Theirs" }
    }, "peer");

    assert.equal(history.undo(HISTORY_SCOPE), false);
    assert.deepEqual(document.tree.actor("P")?.overrides?.actors?.window, { name: "Theirs" });
  });
});
