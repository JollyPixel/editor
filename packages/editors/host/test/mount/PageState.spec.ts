// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PageState } from "#src/mount/PageState.ts";
import {
  editorState,
  resetStandalonePage
} from "../helpers/standalone.ts";

test("PageState shows a loading bar while booting, blocking input while switching, until disposed", (t) => {
  t.after(resetStandalonePage);
  const page = new PageState();
  function loadingBar() {
    return document.querySelector("jolly-editor-loading-bar");
  }

  for (const [state, hidden, blocking] of [
    ["booting", false, false],
    ["ready", true, false],
    ["switching", false, true],
    ["failed", true, false]
  ] as const) {
    page.show(state);
    assert.equal(editorState(), state);
    assert.deepEqual([loadingBar()?.hidden, loadingBar()?.blocking], [hidden, blocking], state);
  }

  page.dispose();
  assert.equal(loadingBar(), null);
});
