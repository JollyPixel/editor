// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRecord } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { scriptImports } from "#src/manifest/GameManifest.ts";

describe("scriptImports", () => {
  test("maps every form a relative import may take to the script's module, escaped, at the base", () => {
    const records = [
      ["enemy", "script", "scripts/ai/my enemy.ts"],
      ["odd", "script", "100%/why?#1.ts"],
      ["grass", "texture", "textures/grass.png"]
    ].map(([id, kind, path]) => new AssetRecord({
      id,
      kind,
      path,
      revision: `${id}-rev`
    }));

    const enemy = "../api/game/modules/scripts/ai/my enemy";
    const odd = "../api/game/modules/100%25/why%3F%231";
    assert.deepEqual(scriptImports(records, "../api/game/"), {
      [enemy]: `${enemy}.ts.js?revision=enemy-rev`,
      [`${enemy}.js`]: `${enemy}.ts.js?revision=enemy-rev`,
      [`${enemy}.ts`]: `${enemy}.ts.js?revision=enemy-rev`,
      [odd]: `${odd}.ts.js?revision=odd-rev`,
      [`${odd}.js`]: `${odd}.ts.js?revision=odd-rev`,
      [`${odd}.ts`]: `${odd}.ts.js?revision=odd-rev`
    });
  });
});
