// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { playRoute } from "#src/offline/offlineRequest.ts";

// CONSTANTS
const kRoot = "https://games.example/studio/";

describe("playRoute", () => {
  test("serves the play page and the game API from the studio root, and nothing else", () => {
    for (const [mode, path, served] of [
      ["navigate", "play/?start=a&offline=studio", true],
      ["navigate", "play/index.html", true],
      ["cors", "api/game/builds/a/r/grass.png", true],
      ["cors", "api/game/modules/Player.ts.js?revision=r", true],
      ["navigate", "play/sw.js", false],
      ["navigate", "api/game/", false],
      ["cors", "assets/play.js", false],
      ["cors", "https://games.example/other/api/game/", false],
      ["cors", "https://cdn.example/studio/api/game/", false]
    ] as const) {
      const { href } = new URL(path, kRoot);

      assert.equal(playRoute({ url: href, mode }, new URL(kRoot)), served ? path : null, `${mode} ${path}`);
    }
  });
});
