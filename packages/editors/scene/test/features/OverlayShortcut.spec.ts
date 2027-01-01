// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { OverlayShortcut } from "#src/features/viewport/overlays/OverlayShortcut.ts";

test("the held shortcut restores overlays on release, blur or pointer input", () => {
  const changes: boolean[] = [];
  const shortcut = new OverlayShortcut((shown) => changes.push(shown));
  const key = new KeyboardEvent("keydown", { code: "KeyJ" });
  shortcut.hold(key);
  window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyH" }));
  assert.deepEqual(changes, [false]);

  window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyJ" }));
  shortcut.hold(key);
  window.dispatchEvent(new Event("blur"));
  shortcut.hold(key);
  window.dispatchEvent(new Event("pointerdown"));
  shortcut.restore();
  assert.deepEqual(changes, [false, true, false, true, false, true]);
});
