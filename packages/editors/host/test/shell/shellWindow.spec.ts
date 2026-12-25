// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { shellWindow } from "#src/shell/shellWindow.ts";
import { EDITOR_WINDOW_NAME_PREFIX } from "#src/shell/windowName.ts";
import { stubProperty } from "../helpers/stub.ts";

test("shellWindow trusts the opener only in a window named by the studio, else the parent", () => {
  const [opener, parent] = [new EventTarget(), new EventTarget()];
  const name = `${EDITOR_WINDOW_NAME_PREFIX}map`;
  for (const [page, expected] of [
    [{ name, opener, parent: window }, { port: opener, framed: false }],
    [{ name: "popup", opener, parent: window }, null],
    [{ name, opener: null, parent: window }, null],
    [{ name: "", opener: null, parent }, { port: parent, framed: true }]
  ] as const) {
    const restores = Object.entries(page).map(
      ([property, value]) => stubProperty(window, property, value)
    );
    const shell = shellWindow();
    for (const restore of restores) {
      restore();
    }

    assert.equal(shell?.port, expected?.port);
    assert.equal(shell?.framed, expected?.framed);
  }
});
