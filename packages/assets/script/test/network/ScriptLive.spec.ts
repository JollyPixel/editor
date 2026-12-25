// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { roomBinding } from "@jolly-pixel/asset-server/testing";

// Import Internal Dependencies
import { scriptAssetKind } from "#src/asset/scriptAssetKind.ts";
import { ScriptText } from "#src/model/ScriptText.ts";
import { TextEdit } from "#src/model/TextEdit.ts";
import { ScriptLive } from "#src/network/ScriptLive.ts";
import type { ScriptNetworkCommand } from "#src/network/types.ts";
import { ScriptSession } from "../helpers/ScriptSession.ts";

function insertion(
  at: number,
  insert: string,
  basis = 0
): ScriptNetworkCommand {
  return {
    action: "edited",
    changes: [{ at, insert }],
    clientId: "A",
    seq: 1,
    timestamp: 0,
    basis
  };
}

function openLive(
  restored = 0,
  capacity?: number
) {
  let version = restored;
  const state = new ScriptText("ab");
  const live = new ScriptLive(
    roomBinding({ kind: "script", state, version: () => version }),
    { capacity }
  );

  return {
    live,
    state,
    changes: (command: ScriptNetworkCommand) => live.arbitrate(command)?.command.changes ?? null,
    commit: (command: ScriptNetworkCommand) => live.arbitrate(command)?.commit?.(++version)
  };
}

describe("script live arbitration", () => {
  test("refuses an edit based on the text from before a reload", () => {
    const { live, state, changes, commit } = openLive();

    commit(insertion(0, "x"));
    state.replace("replaced");
    live.reloaded();

    assert.equal(changes(insertion(1, "y")), null);
    assert.deepEqual(changes(insertion(1, "y", 1)), [{ at: 1, insert: "y" }]);
  });

  test("refuses an edit inserting a carriage return or outside the text", () => {
    const { changes } = openLive();

    assert.equal(changes(insertion(0, "x\r\n")), null);
    assert.equal(changes(insertion(3, "x")), null);
    assert.deepEqual(changes(insertion(0, "x\n")), [{ at: 0, insert: "x\n" }]);
  });

  test("rebases an edit onto the commits it missed, restored ones included, as far as it keeps them", () => {
    const { live, changes, commit } = openLive(1, 2);
    live.restore(insertion(0, "x"), 1);
    assert.deepEqual(changes(insertion(1, "y")), [{ at: 2, insert: "y" }]);

    commit(insertion(0, "x", 1));
    commit(insertion(0, "x", 2));

    assert.equal(changes(insertion(0, "y")), null);
    assert.deepEqual(changes(insertion(0, "y", 1)), [{ at: 0, insert: "y" }]);
  });
});

describe("script live format", () => {
  test("a joining peer gets the .editorconfig format and the file saves with its line ending", async() => {
    const session = new ScriptSession("a\nb\n", {
      path: "scripts/player.ts",
      files: {
        ".editorconfig": "root = true\n[*.ts]\nindent_style = tab\nend_of_line = crlf\n"
      }
    });
    const alice = await session.join("A");
    alice.document.edit(TextEdit.insertion(0, "x"));
    await session.settle("xa\nb\n");
    const { document } = await session.join("B");

    assert.deepEqual(document.format.toJSON(), {
      indentStyle: "tab",
      indentSize: 2,
      tabWidth: 2
    });
    assert.equal(
      new TextDecoder().decode(await scriptAssetKind().serialize(session.server.state)),
      "xa\r\nb\r\n"
    );
  });
});
