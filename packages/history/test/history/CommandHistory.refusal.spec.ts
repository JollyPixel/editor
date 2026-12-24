// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { NumbersDocument, setup } from "../helpers/history/NumbersDocument.ts";

describe("CommandHistory refusal", () => {
  test("a peer writing inside a value the step guards refuses it at once; undo passes over it", () => {
    const { history, document, refused, skipped } = setup();
    const info = { label: "Set b", refused: { reason: "peer", clientId: "alice" } };
    document.set("a", 1);
    document.set("b", 1);
    const counts: number[] = [];
    history.on("change", (_scope, state) => counts.push(state.undoCount));

    document.applyRemote({ key: "b/inner", value: 5 }, "alice");
    document.applyRemote({ key: "b/inner", value: 6 }, "bob");
    document.applyRemote({ key: "c", value: 7 }, "bob");

    assert.deepEqual([refused, skipped, counts], [[info], [], [1]]);
    assert.equal(history.undo("build"), true);
    assert.deepEqual([refused, skipped], [[info], [info]]);
    assert.deepEqual(Object.fromEntries(document.values), { b: 1, "b/inner": 6, c: 7 });
  });

  test("a peer edit refuses a step waiting to be redone", () => {
    const { history, document } = setup();
    document.set("a", 1);
    history.undo("build");

    document.applyRemote({ key: "a", value: 5 }, "alice");

    assert.equal(history.state("build").canRedo, false);
    assert.equal(history.state("build").refused.length, 1);
  });

  test("a reload refuses the steps whose values it changed, not those this person changed since", () => {
    const { history, document } = setup();
    document.set("a", 1);
    document.set("b", 2);
    document.scope = null;
    document.set("a", 3);

    document.revert([1]);
    assert.deepEqual(history.state("build").refused, [], "a rewind refuses nothing");
    document.load({ a: 3, b: 9 });

    assert.deepEqual(history.state("build").refused, [{ label: "Set b", refused: { reason: "changed" } }]);
    assert.equal(history.undo("build"), true);
    assert.deepEqual(Object.fromEntries(document.values), { b: 9 });
  });

  test("a document reopened under the same id guards and replays the steps filed before it closed", () => {
    const { history, document, unregister } = setup();
    document.set("a", 1);
    document.set("b", 1);
    unregister();

    const reopened = new NumbersDocument();
    reopened.load({ a: 1, b: 1 });
    history.register(reopened.registration("numbers"));
    reopened.load({ a: 1, b: 2 });

    assert.deepEqual(history.state("build").refused, [{ label: "Set b", refused: { reason: "changed" } }]);
    assert.equal(history.undo("build"), true);
    assert.deepEqual(Object.fromEntries(reopened.values), { b: 2 });
  });

  test("undo refuses a step that is closed, silently changed or no longer applies", () => {
    const { history, document, refused } = setup();
    const other = new NumbersDocument();
    const unregister = history.register(other.registration("other"));
    document.set("locked", 1);
    history.record("build", "Pair", () => {
      document.set("b", 2);
      document.set("c", 2);
    });
    other.set("x", 1);
    let notified = 0;
    history.on("change", () => notified++);

    unregister();
    document.values.set("b", 5);
    document.scope = null;
    document.set("d", 1);
    document.locked.add("locked");

    assert.equal(history.undo("build"), false);
    assert.deepEqual(refused, [
      { label: "Set x", refused: { reason: "closed", documentId: "other" } },
      { label: "Pair", refused: { reason: "changed" } },
      { label: "Set locked", refused: { reason: "gone" } }
    ]);
    assert.deepEqual(history.state("build").refused, refused);
    assert.deepEqual(Object.fromEntries(document.values), { locked: 1, b: 5, c: 2, d: 1 });
    assert.equal(notified, 1);
  });

  test("undo succeeds when only some commands of a step still apply", () => {
    for (const locked of [["a", "x"], ["a", "b"]]) {
      const { history, document } = setup();
      const other = new NumbersDocument();
      history.register(other.registration("other"));
      history.record("build", "Both", () => {
        document.set("a", 1);
        document.set("b", 1);
        other.set("x", 1);
      });
      for (const key of locked) {
        document.locked.add(key);
        other.locked.add(key);
      }

      assert.equal(history.undo("build"), true, `locked ${locked}`);
      assert.deepEqual([...document.values.keys(), ...other.values.keys()], locked);
    }
  });

  test("undo passes over the steps a listener undid or removed while it ran", () => {
    for (const [react, expected] of [["undo", {}], ["removeScope", { a: 1, b: 1 }]] as const) {
      const { history, document, refused } = setup();
      document.set("a", 1);
      document.set("b", 1);
      document.set("c", 1);
      document.applyRemote({ key: "c", value: 5 }, "alice");
      document.applyRemote({ key: "c", value: undefined }, "alice");
      let reacted = false;
      history.on("skipped", () => {
        if (!reacted) {
          reacted = true;
          history[react]("build");
        }
      });

      history.undo("build");

      assert.deepEqual(Object.fromEntries(document.values), expected, react);
      assert.equal(refused.length, 1, react);
    }
  });
});

describe("CommandHistory receipts", () => {
  test("a peer edit or a reload refuses a step only once its edit is confirmed", () => {
    for (const version of [12, undefined]) {
      const { history, document } = setup({ synced: true });
      const change = document.set("a", 1);

      document.applyRemote({ key: "a", value: 4 }, "alice");
      document.load({ a: 5 });
      document.replayPending({ key: "a", value: 1 });
      assert.deepEqual(history.state("build").refused, [], `pending ${version}`);
      document.receipts.confirm(change, version);
      document.applyRemote({ key: "a", value: 6 }, "alice");

      assert.equal(history.state("build").canUndo, false, `confirmed ${version}`);
    }
  });

  test("an undo replays with the newest version of its step, 0 before any", () => {
    for (const [versions, basis] of [[[], 0], [[12, 8], 12]] as const) {
      const { history, document } = setup({ synced: true });
      const changes = history.record("build", null, () => [document.set("a", 1), document.set("b", 1)]);
      versions.forEach((version, index) => document.receipts.confirm(changes[index], version));

      document.replayPending({ key: "a", value: 3 });
      assert.equal(history.undo("build"), true);

      assert.equal(document.changes.at(-1)?.basis, basis);
    }
  });

  test("an edit the server refuses refuses its step, once", () => {
    const { history, document, refused } = setup({ synced: true });

    const changes = history.record("build", null, () => [document.set("a", 1), document.set("b", 1)]);
    changes.forEach((change) => document.receipts.refuse(change));

    assert.deepEqual(refused, [{ label: "Set a", refused: { reason: "server" } }]);
    assert.deepEqual(history.state("build").refused, refused);
  });

  test("an undo the server refuses puts the step back refused and drops its redo", () => {
    const { history, document, refused } = setup({ synced: true });
    document.receipts.confirm(document.set("a", 1), 3);
    history.undo("build");
    assert.equal(history.state("build").canRedo, true);
    const change = document.changes.at(-1);
    assert.ok(change);
    let notified = 0;
    history.on("change", () => notified++);

    document.receipts.refuse(change);

    const { canUndo, canRedo } = history.state("build");
    assert.deepEqual([canUndo, canRedo], [false, false]);
    assert.deepEqual(history.state("build").refused, [{ label: "Set a", refused: { reason: "server" } }]);
    assert.deepEqual([refused.length, notified], [1, 1]);

    document.set("b", 1);
    history.undo("build");
    const undone = document.changes.at(-1);
    assert.ok(undone);
    document.set("c", 1);
    document.receipts.refuse(undone);
    assert.equal(refused.length, 1, "a redo already dropped brings nothing back");
  });

  test("a step waits on no receipt of a change without an inverse", () => {
    const { history, document } = setup({ synced: true });

    const change = history.record("build", "Both", () => {
      document.set("cursor", 1);

      return document.set("a", 1);
    });
    document.receipts.confirm(change, 3);
    document.applyRemote({ key: "a", value: 4 }, "alice");

    assert.deepEqual(history.state("build").refused, [
      { label: "Both", refused: { reason: "peer", clientId: "alice" } }
    ]);
  });

  test("ignores the receipts of an edit in no step, or in a removed scope", () => {
    const { history, document, refused } = setup({ synced: true });
    document.scope = "paint";
    const removed = [document.set("a", 1), document.set("b", 1)];
    history.undo("paint");
    history.removeScope("paint");
    removed.push(history.record("paint", null, () => {
      history.removeScope("paint");

      return document.set("a", 3);
    }));
    document.scope = null;
    const unscoped = document.set("a", 2);

    document.receipts.confirm(unscoped, 2);
    document.receipts.refuse(unscoped);
    removed.forEach((change) => document.receipts.refuse(change));

    assert.deepEqual(refused, []);
  });
});
