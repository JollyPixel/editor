// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { SceneCommand } from "#src/model/types.ts";
import {
  CONNECTION,
  HISTORY_SCOPE,
  historyScene
} from "../helpers/scene.ts";

// CONSTANTS
const kPool = { action: "component-overridden", id: "P", path: "pool" } as const;
const kHide = { signal: "toggled", actor: "B", action: "hide" } as const;

function openScene() {
  const { document, history } = historyScene();
  const commands: SceneCommand[] = [];
  document.on("change", ({ command }) => commands.push(command));

  return { document, history, commands };
}

describe("SceneDocument connections", () => {
  test("replaces a connection in place, and ignores the removal of one already gone", () => {
    const { document, history, commands } = openScene();
    const before = document.tree.toJSON();

    history.record(HISTORY_SCOPE, "Connect", () => assert.ok(document.writeComponent("switch", {
      connections: { inner: kHide, outer: null, gone: null }
    })));
    assert.deepEqual(commands, [
      { action: "connection-changed", componentId: "switch", connection: { ...kHide, id: "inner" } },
      { action: "connection-removed", componentId: "switch", id: "outer" }
    ]);
    assert.ok(history.undo(HISTORY_SCOPE));
    assert.deepEqual(document.tree.toJSON(), before);
  });

  test("applies nothing when one of the writes is refused", () => {
    const { document, commands } = openScene();

    assert.equal(document.writeComponent("switch", { connections: { inner: null, "a/b": kHide } }), false);
    assert.equal(document.writeComponent("switch", {}), false);
    assert.deepEqual(commands, []);
  });

  test("edits a connection of an instance in one command, and one of its prefab under a new id", () => {
    const { document, history, commands } = openScene();
    document.connect("P/pool", { ...CONNECTION, id: "own" });
    commands.length = 0;
    const before = document.tree.toJSON();

    history.record(HISTORY_SCOPE, "Edit", () => assert.ok(document.reconnect("P/pool", "own", kHide)));
    assert.deepEqual(commands, [{ ...kPool, set: { connections: { own: kHide } } }]);
    history.undo(HISTORY_SCOPE);
    assert.deepEqual(document.tree.toJSON(), before);

    commands.length = 0;
    assert.ok(document.reconnect("P/pool", "inherited", kHide));
    assert.equal(commands.length, 1);
    const { inherited, own, ...added } =
      document.tree.actor("P")?.overrides?.components?.pool.connections ?? {};
    assert.deepEqual([inherited, own], [null, CONNECTION]);
    assert.deepEqual(Object.values(added), [kHide]);
  });

  test("overrides those of an instance, and forgets the ones only the instance had", () => {
    const { document, history, commands } = openScene();
    const before = document.tree.toJSON();

    history.record(HISTORY_SCOPE, "Connect", () => {
      assert.equal(document.connect("P/pool", { ...CONNECTION, id: "c1" }), "c1");
      assert.ok(document.disconnect("P/pool", "inherited"));
      assert.ok(document.disconnect("P/pool", "c1"));
    });
    assert.deepEqual(commands, [
      { ...kPool, set: { connections: { c1: CONNECTION } } },
      { ...kPool, set: { connections: { inherited: null } } },
      { ...kPool, unset: { connections: ["c1"] } }
    ]);
    assert.deepEqual(
      document.tree.actor("P")?.overrides?.components?.pool.connections,
      { inherited: null }
    );
    assert.ok(history.undo(HISTORY_SCOPE));
    assert.deepEqual(document.tree.toJSON(), before);
  });
});
