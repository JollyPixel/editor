// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { setup } from "../helpers/history/NumbersDocument.ts";

describe("CommandHistory receipts", () => {
  test("ignores peer edits ordered before the step, and undoes with the step's version", () => {
    const { history, document } = setup({ synced: true });

    const change = document.set("a", 1);
    assert.ok(change);
    document.peer("a", 4, "alice");
    document.echo("a", 1);
    document.receipts.confirm(change, 12);

    assert.equal(history.undo("build"), true);
    assert.deepEqual(document.bases, [12]);

    const changeA = document.set("a", 1);
    assert.ok(changeA);
    document.receipts.confirm(changeA, 20);
    document.peer("a", 6, "alice");
    assert.equal(history.state("build").canUndo, false, "after its version, the peer edit counts");
  });

  test("an undo whose edit is not confirmed yet replays with basis 0", () => {
    const { history, document } = setup({ synced: true });

    document.set("a", 1);
    history.undo("build");

    assert.deepEqual(document.bases, [0]);
  });

  test("a confirmation without a version still settles the step", () => {
    const { history, document } = setup({ synced: true });

    const changeA = document.set("a", 1);
    assert.ok(changeA);
    document.receipts.confirm(changeA, undefined);
    document.peer("a", 4, "alice");

    assert.equal(history.state("build").canUndo, false);
  });

  test("an edit the server refuses refuses its step", () => {
    const { history, document } = setup({ synced: true });

    const changeA = document.set("a", 1);
    assert.ok(changeA);
    document.receipts.refuse(changeA);

    assert.deepEqual(history.state("build").refused, [
      { label: "Set a", refused: { reason: "server" } }
    ]);
  });

  test("an undo the server refuses puts the step back refused and drops its redo", () => {
    const { history, document } = setup({ synced: true });
    const changeA = document.set("a", 1);
    assert.ok(changeA);
    document.receipts.confirm(changeA, 3);

    history.undo("build");
    assert.equal(history.state("build").canRedo, true);
    const change = document.changes.at(-1);
    assert.ok(change);
    document.receipts.refuse(change);

    const state = history.state("build");
    assert.deepEqual(
      [state.canUndo, state.canRedo, state.refused],
      [false, false, [{ label: "Set a", refused: { reason: "server" } }]]
    );
  });

  test("a change without an inverse joins no step, so the step waits on no receipt of it", () => {
    const { history, document } = setup({ synced: true });

    const change = history.record("build", "Both", () => {
      document.set("cursor", 1);

      const changeA = document.set("a", 1);
      assert.ok(changeA);

      return changeA;
    });
    document.receipts.confirm(change, 3);
    document.peer("a", 4, "alice");

    assert.deepEqual(history.state("build").refused, [
      { label: "Both", refused: { reason: "peer", clientId: "alice" } }
    ]);
  });

  test("ignores receipts of an edit that filed no step", () => {
    const { history, document, activate } = setup({ synced: true });
    activate(null);

    const change = document.set("a", 1);
    assert.ok(change);
    document.receipts.confirm(change, 2);
    document.receipts.refuse(change);

    assert.deepEqual([history.state("build").undoCount, history.state("build").refused], [0, []]);
  });
});
