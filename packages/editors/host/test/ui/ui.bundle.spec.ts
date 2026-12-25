// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { bundledModules } from "../helpers/bundledModules.ts";

test("a bare @jolly-pixel/editor.host/ui import keeps the element and icon registrations", async() => {
  const modules = await bundledModules("@jolly-pixel/editor.host/ui");

  assert.deepEqual(
    modules.filter((name) => /^(EditorToolbar|toolbarIcons)\.js$/.test(name)),
    ["EditorToolbar.js", "toolbarIcons.js"]
  );
});
