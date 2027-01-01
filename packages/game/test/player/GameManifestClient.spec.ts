// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GameManifestClient } from "#src/player/GameManifestClient.ts";
import { MOON_SETTINGS } from "../helpers/gameSettings.ts";

// CONSTANTS
const kManifest = {
  version: 1,
  start: "arena",
  assets: {
    version: 1,
    assets: [
      {
        id: "arena",
        kind: "scene",
        path: "levels/arena.scene.json",
        revision: "abc@v3"
      },
      {
        id: "ship",
        kind: "model",
        path: "models/my ship.bin"
      }
    ]
  },
  artifacts: {
    arena: "builds/arena/abc%40v3/arena.scene.json",
    ship: "builds/ship/current/my%20ship.bin"
  },
  ...MOON_SETTINGS
};

function manifestClient(
  url: string
) {
  const requested: string[] = [];

  return {
    requested,
    client: new GameManifestClient({
      url,
      fetch: async(input) => {
        requested.push(String(input));

        return Response.json(kManifest);
      }
    })
  };
}

describe("GameManifestClient", () => {
  test("loads the game of a start scene and resolves project paths to absolute build URLs", async() => {
    const url = "http://localhost/studio/api/game/";
    const { client, requested } = manifestClient(url);

    const { start, catalog, resolveURL, ...settings } = await client.load("arena");

    assert.deepEqual(requested, [`${url}?start=arena`]);
    assert.equal(start, "arena");
    assert.equal(catalog.get("arena").path.toString(), "levels/arena.scene.json");
    assert.partialDeepStrictEqual(settings, MOON_SETTINGS);
    for (const [path, resolved] of [
      ["levels/arena.scene.json", `${url}builds/arena/abc%40v3/arena.scene.json`],
      ["models/./my ship.bin", `${url}builds/ship/current/my%20ship.bin`],
      ["models/my%20ship.bin", `${url}builds/ship/current/my%20ship.bin`],
      ["models/missing.png", "models/missing.png"],
      ["data:text/plain,hi", "data:text/plain,hi"]
    ]) {
      assert.equal(resolveURL(path), resolved);
    }
  });

  test("leaves the start to the project when none is named", async() => {
    const url = "http://localhost/studio/api/game/";
    const { client, requested } = manifestClient(url);

    await client.load(null);

    assert.deepEqual(requested, [url]);
  });

  test("loads an exported game.json and resolves its artifacts beside it", async() => {
    const { client, requested } = manifestClient("http://localhost/quest/");

    const game = await client.loadExported();

    assert.deepEqual(requested, ["http://localhost/quest/game.json"]);
    assert.equal(game.start, "arena");
    assert.equal(
      game.resolveURL("levels/arena.scene.json"),
      "http://localhost/quest/builds/arena/abc%40v3/arena.scene.json"
    );
  });
});
