// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { bundledModules } from "../helpers/bundledModules.ts";

describe("@jolly-pixel/editor.host/ui bundle", () => {
  test("keeps the element and icon registrations of a bare import", async() => {
    const modules = await bundledModules("@jolly-pixel/editor.host/ui");

    assert.deepStrictEqual(
      modules.filter(
        (name) => /^(EditorToolbar|toolbarIcons)\.js$/.test(name)
      ),
      ["EditorToolbar.js", "toolbarIcons.js"]
    );
  });
});
