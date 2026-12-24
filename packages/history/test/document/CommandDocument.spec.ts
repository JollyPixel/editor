// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChangeReceipts,
  CommandChange,
  SnapshotDocument,
  type DocumentResetCause
} from "#src/index.ts";
import { NumbersDocument } from "../helpers/history/NumbersDocument.ts";

describe("CommandDocument", () => {
  test("each origin fixes the inverse, peer and basis of its change, read before it applied", () => {
    const document = new NumbersDocument();

    document.set("a", 1);
    document.set("a", 2);
    assert.equal(document.applyRemote({ key: "a", value: 3 }, "peer"), true);
    document.applyRemote({ key: "a", value: 4 });
    const replayed = document.replayPending({ key: "a", value: 5 });
    const stepped = document.applyStep({ key: "taken", value: 6 }, 7);

    assert.deepEqual(
      document.changes.map((change) => [
        change.origin, change.command.key, change.image, change.inverse, change.clientId, change.basis
      ]),
      [
        ["local", "a", undefined, [{ key: "a", value: undefined }], null, undefined],
        ["local", "a", 1, [{ key: "a", value: 1 }], null, undefined],
        ["remote", "a", 2, [], "peer", undefined],
        ["remote", "a", 3, [], null, undefined],
        ["replay", "a", 4, [], null, undefined],
        ["local", "free", undefined, [{ key: "free", value: undefined }], null, 7]
      ]
    );
    assert.deepEqual([replayed, stepped], document.changes.slice(-2));
    assert.deepEqual(Object.fromEntries(document.values), { a: 5, free: 6 });
    assert.deepEqual(CommandChange.local("command", null).inverse, []);
  });

  test("a command the state refuses changes nothing and emits nothing", () => {
    const document = new NumbersDocument();
    document.locked.add("a");
    const command = { key: "a", value: 1 };

    assert.throws(() => document.set("a", 1), { message: "\"a\" is locked" });
    assert.equal(document.applyRemote(command, "peer"), false);
    assert.equal(document.replayPending(command), null);
    assert.equal(document.applyStep(command), null);
    assert.deepEqual([document.changes.length, document.values.size], [0, 0]);
  });

  test("load resets with \"load\", and revert with \"rewind\" only when it has images", () => {
    const document = new NumbersDocument();
    const resets: DocumentResetCause[] = [];
    function listener(cause: DocumentResetCause) {
      resets.push(cause);
    }
    document.on("reset", listener);

    document.load({ a: 1 });
    document.revert([]);
    assert.deepEqual(Object.fromEntries(document.values), { a: 1 });
    document.revert([1, undefined]);
    document.off("reset", listener);
    document.load({ restored: 2 });

    assert.deepEqual(resets, ["load", "rewind"]);
    assert.deepEqual(Object.fromEntries(document.values), { restored: 2 });
  });

  test("an editor's panels subscribe to change without a leak warning", (t) => {
    const warn = t.mock.method(console, "warn", () => undefined);
    const document = new NumbersDocument();

    for (let panel = 1; panel < 32; panel++) {
      document.subscribe("change", () => undefined);
    }

    assert.equal(warn.mock.callCount(), 0);
  });

  test("SnapshotDocument holds its empty value, then the decoded value of each loaded snapshot", () => {
    const document = new SnapshotDocument<string, number | null>(null, (snapshot) => snapshot.length);
    const resets: DocumentResetCause[] = [];
    document.subscribe("reset", (cause) => resets.push(cause));
    assert.equal(document.value, null);

    document.load("abc");

    assert.equal(document.value, 3);
    assert.deepEqual(resets, ["load"]);
    assert.throws(
      () => document.revert([null]),
      { message: "A snapshot document has no command to rewind." }
    );
  });

  test("receipts take a single sync client at a time", () => {
    const receipts = new ChangeReceipts<object>();
    const detach = receipts.attach();

    assert.throws(
      () => receipts.attach(),
      { message: "ChangeReceipts: a sync client already writes these receipts." }
    );
    detach();
    assert.equal(receipts.attached, false);
    receipts.attach();
    assert.equal(receipts.attached, true);
  });
});
