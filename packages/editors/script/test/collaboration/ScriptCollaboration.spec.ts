// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";
import { FakeNetwork } from "@jolly-pixel/network/testing";
import { PeopleFilter } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { ScriptCollaboration } from "#src/collaboration/ScriptCollaboration.ts";
import { FakePendingChanges } from "../helpers/pendingChanges.ts";

function setup() {
  const network = new FakeNetwork();
  const document = new ScriptDocument();
  document.load("let a = 1;\nlet b;\n");
  const pendingChanges = new FakePendingChanges();
  const people = new PeopleFilter();
  function join(
    clientId: string
  ): ScriptCollaboration {
    return new ScriptCollaboration({
      room: network.connect(clientId),
      document,
      pendingChanges,
      people
    });
  }

  return {
    document,
    join,
    local: join("A"),
    bob: join("B"),
    people,
    pendingChanges
  };
}

function shown(
  { carets }: ScriptCollaboration
) {
  return carets.map(({ peer, caret }) => [peer.clientId, caret.toJSON()]);
}

describe("ScriptCollaboration", () => {
  test("shows the caret of each other peer until they clear it, also to who joins later", () => {
    const { local, bob, join } = setup();
    let announced: unknown;
    local.subscribe("caretsChange", () => {
      announced = shown(local);
    });

    bob.publish(new ScriptCaret(4, 5));
    assert.deepEqual(shown(local), [["B", { anchor: 4, head: 5 }]]);
    assert.deepEqual(announced, shown(local));
    assert.deepEqual(shown(bob), []);
    assert.deepEqual(shown(join("C")), shown(local));

    bob.publish(null);
    assert.deepEqual([shown(local), announced], [[], []]);
  });

  test("a peer caret follows the edits, past the text its own author types only", () => {
    const cases = [
      ["C", 4, TextEdit.insertion(0, "// C\n"), 9],
      ["C", 4, TextEdit.insertion(4, "x"), 4],
      ["B", 4, TextEdit.insertion(4, "x"), 5],
      ["B", 10, TextEdit.deletion(9, ";"), 9]
    ] as const;
    for (const [author, at, edit, expected] of cases) {
      const { document, local, bob } = setup();
      bob.publish(ScriptCaret.collapsed(at));

      document.applyRemote(edit, author);
      assert.equal(local.carets[0]?.caret.head, expected, `${author} ${JSON.stringify(edit)}`);
    }
  });

  test("a peer caret stays where it was in a reloaded script, clamped to its text", () => {
    const { document, local, bob } = setup();
    bob.publish(new ScriptCaret(2, 9));

    document.load("short");
    assert.deepEqual(shown(local), [["B", { anchor: 2, head: 5 }]]);
  });

  test("a caret moved by an unconfirmed edit is published once the edit is confirmed", () => {
    const { local, bob, pendingChanges } = setup();
    bob.publish(new ScriptCaret(4, 4));

    pendingChanges.pending = 1;
    bob.publish(new ScriptCaret(5, 5));
    bob.publish(new ScriptCaret(6, 6));
    assert.equal(local.carets[0]?.caret.head, 4);

    pendingChanges.confirm();
    assert.equal(local.carets[0]?.caret.head, 6);
  });

  test("leaves out the carets of hidden people, and follows the edits for them", () => {
    const { document, local, bob, people } = setup();
    bob.publish(ScriptCaret.collapsed(4));
    let announced: unknown;
    local.subscribe("caretsChange", () => {
      announced = shown(local);
    });

    people.shown = "nobody";
    assert.deepEqual([shown(local), announced], [[], []]);

    document.applyRemote(TextEdit.insertion(0, "// C\n"), "C");
    people.shown = "everyone";
    assert.equal(local.carets[0]?.caret.head, 9);
  });

  test("announces nothing once disposed", () => {
    const { document, local, bob } = setup();
    bob.publish(new ScriptCaret(4, 4));
    let announced = 0;
    local.subscribe("caretsChange", () => announced++);

    local.dispose();
    announced = 0;
    document.applyRemote(TextEdit.insertion(0, "x"), "C");
    bob.publish(new ScriptCaret(5, 5));
    assert.equal(announced, 0);
  });
});
