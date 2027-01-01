// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { parseGameRequest } from "#src/routes/GameRequest.ts";

describe("parseGameRequest", () => {
  test("reads each game route with its validated params and query, refusing the others", () => {
    for (const [url, expected] of [
      ["?start=arena", { route: "manifest", query: { start: "arena" } }],
      [
        "builds/grass/r1/grass%20tile.png",
        {
          route: "artifact",
          params: { assetId: "grass", revision: "r1", name: "grass tile.png" }
        }
      ],
      [
        "modules/scripts/my%20player.ts.js?revision=r2",
        {
          route: "module",
          params: { "*": "scripts/my player.ts.js" },
          query: { revision: "r2" }
        }
      ],
      ["physics/backend.js", { route: "physics" }],
      ["export", { route: "export", query: { assets: "reachable" } }],
      ["", { route: "manifest", query: {} }],
      ["builds//r1/grass.png", null],
      ["builds/grass/r1", null],
      ["builds/grass/r1/grass.png/more", null],
      ["modules/%E0%A4%A.js", null],
      ["scores", null]
    ] as const) {
      const { pathname, searchParams } = new URL(url, "http://game.invalid/");

      assert.deepEqual(parseGameRequest(pathname.slice(1), searchParams), expected, url);
    }
  });
});
