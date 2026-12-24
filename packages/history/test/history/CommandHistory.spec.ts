// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandHistory, EMPTY_HISTORY_STATE } from "#src/index.ts";
import { NumbersDocument, setup } from "../helpers/history/NumbersDocument.ts";

describe("CommandHistory", () => {
  test("files each local change in the scope its document resolves, or in none", () => {
    const { history, document } = setup();
    assert.deepEqual(history.state("build"), EMPTY_HISTORY_STATE);
    assert.ok(Object.isFrozen(EMPTY_HISTORY_STATE));

    document.set("a", 1);
    document.scope = "paint";
    document.set("b", 1);
    document.scope = null;
    document.set("c", 1);

    assert.deepEqual(history.state("build"), {
      canUndo: true,
      canRedo: false,
      undoLabel: "Set a",
      redoLabel: null,
      undoCount: 1,
      redoCount: 0,
      refused: []
    });
    assert.equal(history.state("paint").undoCount, 1);
    assert.equal(history.undo("paint"), true);
    assert.deepEqual(Object.fromEntries(document.values), { a: 1, c: 1 });
  });

  test("record groups unscoped changes and nested records into one step of its scope", () => {
    const { history, document } = setup();
    document.scope = null;

    history.record("build", "Both", () => {
      document.set("a", 1);
      history.record("paint", "Inner", () => document.set("b", 2));
    });

    assert.deepEqual([history.state("build").undoLabel, history.state("build").undoCount], ["Both", 1]);
    assert.deepEqual(history.state("paint"), EMPTY_HISTORY_STATE);
    assert.equal(history.undo("build"), true);
    assert.equal(document.values.size, 0);
  });

  test("an unnamed record takes the label of its first change, and files even when it throws", () => {
    const { history, document } = setup();

    assert.throws(() => history.record("build", null, () => {
      document.set("a", 1);
      document.set("b", 2);
      throw new Error("edit failed");
    }), { message: "edit failed" });

    assert.deepEqual([history.state("build").undoLabel, history.state("build").undoCount], ["Set a", 1]);
  });

  test("undoes and redoes across documents as one step, and a new step drops the redo", () => {
    const { history, document } = setup();
    const other = new NumbersDocument();
    history.register(other.registration("other"));
    const counts: number[][] = [];
    history.on("change", (_scope, state) => counts.push([state.undoCount, state.redoCount]));

    history.record("build", "Both", () => {
      document.set("a", 1);
      document.set("a", 2);
      other.set("x", 9);
    });
    const unsubscribe = document.subscribe("change", () => assert.equal(other.values.size, 0));
    assert.equal(history.undo("build"), true);
    unsubscribe();
    assert.deepEqual([document.values.size, other.values.size], [0, 0]);
    assert.equal(history.state("build").redoLabel, "Both");

    assert.equal(history.redo("build"), true);
    assert.deepEqual([document.values.get("a"), other.values.get("x")], [2, 9]);

    history.undo("build");
    document.set("b", 2);
    assert.deepEqual(counts, [[1, 0], [0, 1], [1, 0], [0, 1], [1, 0]]);
  });

  test("an edit without an inverse files no step", () => {
    const { history, document } = setup();

    document.set("cursor", 1);
    history.record("build", "Move cursor", () => document.set("cursor", 2));

    assert.equal(history.state("build").canUndo, false);
  });

  test("an open step spans calls until commit, joined by nested steps and blocking undo and redo", () => {
    const { history, document } = setup();
    document.set("a", 1);
    document.set("b", 1);
    history.undo("build");

    const step = history.open("build", "Drag");
    assert.deepEqual([history.undo("build"), history.redo("build")], [false, false]);
    document.set("c", 1);
    history.open("paint", "Inner").commit();
    history.open("paint", "Inner").cancel();
    document.set("d", 2);
    step.commit();
    step.commit();

    assert.deepEqual([history.state("build").undoLabel, history.state("build").undoCount], ["Drag", 2]);
    assert.equal(history.undo("build"), true);
    assert.deepEqual(Object.fromEntries(document.values), { a: 1 });
  });

  test("a cancelled step files nothing and keeps its changes", () => {
    const { history, document } = setup();

    const step = history.open("build", "Drag");
    document.set("a", 1);
    step.cancel();
    step.commit();

    assert.equal(document.values.get("a"), 1);
    assert.equal(history.state("build").canUndo, false);
  });

  test("a registration's compact rewrites the commands a step files", () => {
    const history = new CommandHistory<"build">();
    const document = new NumbersDocument();
    history.register({
      ...document.registration("numbers"),
      resolveScope: () => "build",
      compact: (commands) => commands.slice(0, 1)
    });

    history.record("build", "Twice", () => {
      document.set("a", 1);
      document.set("b", 2);
    });
    history.undo("build");

    assert.deepEqual(Object.fromEntries(document.values), { a: 1 });
  });

  test("keeps the newest steps up to the limit, a positive integer", () => {
    const { history, document } = setup({ limit: 2 });

    document.set("a", 1);
    document.set("a", 2);
    document.set("a", 3);

    assert.deepEqual([1, 2, 3].map(() => history.undo("build")), [true, true, false]);
    assert.equal(document.values.get("a"), 1);
    assert.equal(new CommandHistory().limit, 50);
    for (const limit of [0, 1.5]) {
      assert.throws(() => new CommandHistory({ limit }), RangeError, `${limit}`);
    }
  });

  test("a removed scope drops its steps, the one being recorded included, until its next step", () => {
    const { history, document } = setup();
    history.record("paint", null, () => document.set("a", 1));
    const changes: unknown[] = [];
    function listener(...change: unknown[]) {
      changes.push(change);
    }
    history.on("change", listener);

    history.removeScope("paint");
    history.removeScope("paint");
    assert.deepEqual(changes, [["paint", EMPTY_HISTORY_STATE]]);
    assert.deepEqual([history.undo("paint"), history.redo("paint")], [false, false]);
    assert.equal(document.values.get("a"), 1);

    history.off("change", listener);
    history.record("paint", null, () => {
      document.set("a", 2);
      history.removeScope("paint");
    });
    assert.deepEqual(history.state("paint"), EMPTY_HISTORY_STATE);
    history.record("paint", null, () => document.set("b", 2));
    assert.equal(history.state("paint").undoCount, 1);
    assert.equal(changes.length, 1);
  });

  test("takes one document per id, until dispose releases them and drops every step", () => {
    const { history, document } = setup();
    let notified = 0;
    history.subscribe("change", () => notified++);
    assert.throws(
      () => history.register(document.registration("numbers")),
      { message: "CommandHistory: a document \"numbers\" is already registered." }
    );
    document.set("a", 1);

    history.dispose();
    document.set("b", 2);
    assert.deepEqual(history.state("build"), EMPTY_HISTORY_STATE);

    history.register(document.registration("numbers"));
    document.set("c", 3);
    assert.deepEqual([history.state("build").undoCount, notified], [1, 1]);
  });
});
