// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";
import { FakeNetwork } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { ScriptCollaboration } from "#src/collaboration/ScriptCollaboration.ts";
import { FakePendingChanges } from "../helpers/pendingChanges.ts";

function setup() {
  const network = new FakeNetwork();
  const document = new ScriptDocument();
  document.load("let a = 1;\nlet b;\n");
  const local = new ScriptCollaboration({
    room: network.connect("A"),
    document,
    pendingChanges: new FakePendingChanges()
  });
  const pendingChanges = new FakePendingChanges();
  const bob = new ScriptCollaboration({
    room: network.connect("B"),
    document: new ScriptDocument(),
    pendingChanges
  });

  return {
    document,
    local,
    bob,
    pendingChanges
  };
}

describe("ScriptCollaboration", () => {
  test("shows a peer caret published over presence", () => {
    const { local, bob } = setup();

    bob.publish(new ScriptCaret(4, 5));

    assert.deepEqual(
      local.carets.map(({ peer, caret }) => [peer.clientId, caret.toJSON()]),
      [["B", { anchor: 4, head: 5 }]]
    );
  });

  test("a peer caret stays before the text another peer inserts at it", () => {
    const { document, local, bob } = setup();
    bob.publish(new ScriptCaret(4, 4));

    document.applyRemote(TextEdit.insertion(0, "// C\n"), "C");
    assert.equal(local.carets[0]?.caret.head, 9);

    document.applyRemote(TextEdit.insertion(9, "x"), "C");
    assert.equal(local.carets[0]?.caret.head, 9);
  });

  test("a peer caret moves past the text its own author types", () => {
    const { document, local, bob } = setup();
    bob.publish(new ScriptCaret(4, 4));

    document.applyRemote(TextEdit.insertion(4, "x"), "B");

    assert.equal(local.carets[0]?.caret.head, 5);
  });

  test("a peer caret stays on its line when its author deletes the last character of the line", () => {
    const { document, local, bob } = setup();
    bob.publish(new ScriptCaret(10, 10));

    document.applyRemote(TextEdit.deletion(9, ";"), "B");

    assert.equal(document.text, "let a = 1\nlet b;\n");
    assert.equal(local.carets[0]?.caret.head, 9);
  });

  test("a caret moved by an unconfirmed edit is published once the edit is confirmed", () => {
    const { local, bob, pendingChanges } = setup();
    bob.publish(new ScriptCaret(4, 4));

    pendingChanges.send();
    bob.publish(new ScriptCaret(5, 5));
    bob.publish(new ScriptCaret(6, 6));
    assert.equal(local.carets[0]?.caret.head, 4);

    pendingChanges.confirm();
    assert.equal(local.carets[0]?.caret.head, 6);
  });
});
