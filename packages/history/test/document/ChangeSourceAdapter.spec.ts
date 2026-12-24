// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChangeSourceAdapter,
  CommandHistory,
  type CommandChange,
  type DocumentResetCause
} from "#src/index.ts";
import { NumbersDocument } from "../helpers/history/NumbersDocument.ts";

function setup() {
  const source = new NumbersDocument();
  const adapter = new ChangeSourceAdapter(source);
  const changes: CommandChange<unknown, null>[] = [];
  adapter.subscribe("change", (change) => changes.push(change));

  return { source, adapter, changes };
}

describe("ChangeSourceAdapter", () => {
  test("hands every reader the same history change, of the source's origin", () => {
    const { source, adapter, changes } = setup();

    const change = source.set("a", 1);
    source.applyRemote({ key: "a", value: 2 }, "peer");
    source.replayPending({ key: "a", value: 3 });

    assert.equal(changes[0], adapter.adapt(change));
    assert.deepEqual(
      changes.map((change) => [change.origin, change.command, change.image, change.inverse, change.clientId]),
      [
        ["local", { key: "a", value: 1 }, null, [{ key: "a", value: undefined }], null],
        ["remote", { key: "a", value: 2 }, null, [], "peer"],
        ["replay", { key: "a", value: 3 }, null, [], null]
      ]
    );
  });

  test("undoes through the source, stamping only the replay with the step's version", () => {
    const { source, adapter, changes } = setup();
    const history = new CommandHistory<"main">();
    history.register({
      id: "adapted",
      document: adapter,
      keys: source.keys,
      resolveScope: () => "main"
    });
    adapter.receipts.attach();

    adapter.receipts.confirm(adapter.adapt(source.set("a", 1)), 4);
    assert.equal(history.undo("main"), true);
    assert.equal(source.values.has("a"), false);
    source.set("b", 1);

    assert.deepEqual(changes.map(({ basis }) => basis), [undefined, 4, undefined]);
    source.locked.add("b");
    assert.equal(adapter.applyStep({ key: "b", value: 2 }), null);
  });

  test("forwards resets, and nothing once disposed", () => {
    const { source, adapter, changes } = setup();
    const causes: DocumentResetCause[] = [];
    function listen() {
      adapter.subscribe("reset", (cause) => causes.push(cause));
    }
    listen();

    source.load({});
    adapter.dispose();
    listen();
    source.load({});
    source.set("a", 1);

    assert.deepEqual([causes, changes], [["load"], []]);
  });
});
