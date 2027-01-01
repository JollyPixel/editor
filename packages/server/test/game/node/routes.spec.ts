// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  GAME_URL_PATH,
  GameBuildError
} from "@jolly-pixel/game";

// Import Internal Dependencies
import { gameFailures } from "#src/game/node/routes.ts";
import { assertFailure } from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const kBuildPath = `${GAME_URL_PATH}builds/map-overworld/stale/overworld.voxelmap.json`;

describe("game routes", () => {
  test("serve the build of an asset, revalidated at a revision that is not current", async() => {
    await using backend = await serveBackend();
    const alice = await backend.signedIn();
    const url = new URL(kBuildPath, backend.url);

    const response = await alice.fetch(url);

    const etag = response.headers.get("etag") ?? "";
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
    assert.equal(response.headers.get("cache-control"), "private, no-cache");
    assert.match(etag, /^".+"$/);
    const { blocksets } = await response.json();
    assert.equal(blocksets.length, 1);
    assert.partialDeepStrictEqual(blocksets[0].asset, {
      id: "blockset-overworld",
      kind: "blockset"
    });

    const held = await alice.fetch(url, {
      headers: {
        "if-none-match": etag
      }
    });
    assert.equal(held.status, 304);
    assert.equal(held.headers.get("etag"), etag);
    assert.equal(await held.text(), "");
  });

  test("refuse a visitor, a start that is no scene, an unknown module and an export with none", async() => {
    await using backend = await serveBackend();
    const alice = await backend.signedIn();
    const start = new URL(`${GAME_URL_PATH}?start=map-overworld`, backend.url);

    await assertFailure(await fetch(start), 401, "unauthenticated");
    await assertFailure(await alice.fetch(start), 404, "not-found");
    for (const [path, status, code] of [
      ["modules/missing.ts.js", 404, "not-found"],
      ["physics/backend.js", 404, "not-found"],
      ["export", 409, "not-exportable"]
    ] as const) {
      await assertFailure(
        await alice.fetch(new URL(GAME_URL_PATH + path, backend.url)),
        status,
        code
      );
    }
  });

  test("play the game to anyone once guests are let in, but export it to none of them", async() => {
    await using backend = await serveBackend({ guests: true });
    const build = new URL(kBuildPath, backend.url);
    await assertFailure(await fetch(build), 401, "unauthenticated");
    await backend.signedIn();

    assert.equal((await fetch(build)).status, 200);
    await assertFailure(
      await fetch(new URL(GAME_URL_PATH, backend.url)),
      404,
      "not-found"
    );
    await assertFailure(
      await fetch(new URL(`${GAME_URL_PATH}export`, backend.url)),
      401,
      "unauthenticated"
    );
  });

  test("never throttle artifact requests", async() => {
    await using backend = await serveBackend({ requestsPerMinute: 4 });
    const alice = await backend.signedIn();

    for (let request = 0; request < 6; request++) {
      const { status } = await alice.fetch(new URL(kBuildPath, backend.url));

      assert.equal(status, 200, `request ${request}`);
    }
  });

  test("answer a failed game build with 422 build-failed, naming the asset", () => {
    const failure = gameFailures(
      new GameBuildError("scripts/Player.ts", new Error("\"lodash\" cannot be imported"))
    );

    assert.deepEqual(
      [failure?.status, failure?.code, failure?.message],
      [422, "build-failed", "\"scripts/Player.ts\" cannot be built: \"lodash\" cannot be imported"]
    );
  });
});
