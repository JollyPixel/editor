// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { bundledModules } from "../../helpers/bundledModules.ts";

describe("@jolly-pixel/editor.host/frame bundle", () => {
  test("keeps the title bar and frame menu registrations of a bare import", async() => {
    const modules = await bundledModules("@jolly-pixel/editor.host/frame");

    assert.deepStrictEqual(
      modules.filter((name) => /^(TitleBar|FrameMenu)\.js$/.test(name)),
      ["FrameMenu.js", "TitleBar.js"]
    );
  });
});
