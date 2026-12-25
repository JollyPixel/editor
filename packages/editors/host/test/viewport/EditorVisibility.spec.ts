// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { EditorVisibility } from "#src/viewport/EditorVisibility.ts";
import { FakePage } from "../helpers/viewport/fakePage.ts";

test("EditorVisibility is visible while the shell shows it and the page is visible, until aborted", () => {
  const page = new FakePage();
  const visibility = new EditorVisibility(page);
  const watching = new AbortController();
  const changes: boolean[] = [];
  visibility.watch((visible) => changes.push(visible), watching.signal);

  visibility.shown = false;
  page.switchTo("hidden");
  visibility.shown = true;
  assert.equal(new EditorVisibility(page).visible, false);
  page.switchTo("visible");
  assert.deepEqual(changes, [true, false, true]);
  assert.equal(visibility.visible, true);

  watching.abort();
  visibility.shown = false;
  assert.equal(changes.length, 3);
});
