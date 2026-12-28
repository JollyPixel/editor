// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GameModule } from "#src/manifest/GameModule.ts";

// CONSTANTS
const kGame = new URL("http://localhost/studio/api/game/");

describe("GameModule", () => {
  test("reads back the script of each URL it writes", () => {
    for (const script of ["Player.ts", "scripts/my enemy.ts", "100%/why?#1.ts", "é.js"]) {
      const { href } = new URL(new GameModule(script).url("r@1"), kGame);

      assert.equal(GameModule.fromUrl(href, kGame)?.script, script);
    }
  });

  test("reads no script from a URL outside the game's modules, or badly escaped", () => {
    for (const url of [
      "http://elsewhere/studio/api/game/modules/Player.ts.js",
      "http://localhost/api/game/modules/Player.ts.js",
      `${kGame}builds/Player.ts.js`,
      `${kGame}modules/Player.ts`,
      `${kGame}modules/%E0%A4%A.ts.js`
    ]) {
      assert.equal(GameModule.fromUrl(url, kGame), null, url);
    }
  });
});
