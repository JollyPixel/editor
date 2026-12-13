// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  EditorVisibility,
  type VisibilityDocument
} from "#src/viewport/EditorVisibility.ts";

class FakeDocument extends EventTarget implements VisibilityDocument {
  visibilityState: DocumentVisibilityState = "visible";

  switchTo(
    state: DocumentVisibilityState
  ): void {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

describe("EditorVisibility", () => {
  test("is visible only while the shell shows it and the page is visible", () => {
    const page = new FakeDocument();
    const visibility = new EditorVisibility(page);
    const changes: boolean[] = [];
    visibility.watch((visible) => changes.push(visible), new AbortController().signal);

    visibility.shown = false;
    page.switchTo("hidden");
    visibility.shown = true;
    page.switchTo("visible");

    assert.deepEqual(changes, [true, false, true]);
    assert.equal(visibility.visible, true);
  });

  test("starts hidden on a hidden page", () => {
    const page = new FakeDocument();
    page.visibilityState = "hidden";

    assert.equal(new EditorVisibility(page).visible, false);
  });

  test("stops notifying once the watch is aborted", () => {
    const visibility = new EditorVisibility(new FakeDocument());
    const watching = new AbortController();
    const changes: boolean[] = [];
    visibility.watch((visible) => changes.push(visible), watching.signal);

    watching.abort();
    visibility.shown = false;

    assert.deepEqual(changes, [true]);
  });
});
