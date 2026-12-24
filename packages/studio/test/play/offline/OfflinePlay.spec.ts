// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import {
  PlayerPage,
  type PlayerBundle
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { OfflineUser } from "../../../src/accounts/OfflineUser.ts";
import { OfflinePlayClient } from "../../../src/play/offline/OfflinePlayClient.ts";
import {
  PLAY_ACCEPTED,
  PLAY_ROOT,
  PLAY_TIMEOUT_MS,
  playChannelName
} from "../../../src/play/offline/protocol.ts";
import { OfflineGameSettings } from "../../../src/project/OfflineGameSettings.ts";
import { MOON_SETTINGS } from "../../helpers/gameSettings.ts";
import { offlineGame } from "../../helpers/offlineGame.ts";

async function assertRefused(
  pending: Response | Promise<Response>,
  status: number,
  code: string
): Promise<void> {
  const response = await pending;

  assert.equal(response.status, status);
  assert.equal((await response.json()).code, code);
}

describe("offline Play", () => {
  test("serves the play page with an import map of the project's scripts", async() => {
    await using game = await offlineGame();
    const script = await game.create("scripts/Player.ts", "export {};");

    const response = await game.request("play/?start=arena&offline=studio");

    assert.equal(response.status, 200);
    assert.equal(
      PlayerPage.parse(await response.text()).imports["../api/game/modules/scripts/Player"],
      `../api/game/modules/scripts/Player.ts.js?revision=${game.revision(script)}`
    );
  });

  test("serves the played scene's manifest with the offline settings, and each build at its URL", async() => {
    await using game = await offlineGame();
    const scene = await game.create("levels/arena.scene.json");
    const texture = await game.create("textures/grass.png", "png");
    await game.create("scripts/my player.ts", "export const speed = 1;");

    const manifest = await (await game.request(`api/game/?start=${scene}`)).json();

    assert.equal(manifest.start, scene);
    assert.partialDeepStrictEqual(manifest, {
      physics: MOON_SETTINGS.physics,
      loop: MOON_SETTINGS.loop
    });
    for (const [path, type, cacheControl, body] of [
      [manifest.artifacts[texture], "image/png", "private, max-age=31536000, immutable", "png"],
      [
        "modules/scripts/my%20player.ts.js?revision=older",
        "text/javascript",
        "private, no-cache",
        "export const speed = 1;"
      ]
    ]) {
      const build = await game.request(`api/game/${path}`);

      assert.equal(build.status, 200);
      assert.equal(build.headers.get("content-type"), type);
      assert.equal(build.headers.get("cache-control"), cacheControl);
      assert.equal(await build.text(), body);
    }
  });

  test("answers a refused build as build-failed, and a missing asset or route as not-found", async() => {
    await using game = await offlineGame();
    await game.create("scripts/Bad.ts", "import \"lodash\";");

    for (const [path, status, code] of [
      ["api/game/modules/scripts/Bad.ts.js", 422, "build-failed"],
      ["api/game/?start=missing", 404, "not-found"],
      ["assets/play.js", 404, "not-found"]
    ] as const) {
      await assertRefused(game.request(path), status, code);
    }
  });

  test("exports the game only once a default scene is set", async() => {
    await using game = await offlineGame();
    const user = new OfflineUser(new Preferences(), new OfflineGameSettings(game.offline));
    const scene = await game.create("levels/arena.scene.json");

    await assertRefused(game.request("api/game/export"), 409, "not-exportable");
    game.game.start = scene;
    const { fileName, blob } = await user.exportGame("reachable");

    assert.equal(fileName, "game.zip");
    assert.equal(blob.type, "application/zip");
    assert.equal(await blob.slice(0, 2).text(), "PK");
  });

  test("answers project-unavailable when no studio tab serves the project", async(context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const client = new OfflinePlayClient("offline-play-nobody");

    const expired = client.request("api/game/?start=arena");
    context.mock.timers.tick(PLAY_TIMEOUT_MS);
    await assertRefused(expired, 503, "project-unavailable");

    const closed = client.request("api/game/?start=arena");
    client.close();
    await assertRefused(closed, 503, "project-unavailable");
    await assert.rejects(client.fetch("http://elsewhere/api/game/"), /serves only GET/);
    await assert.rejects(client.fetch(PLAY_ROOT, { method: "POST" }), /serves only GET/);
  });

  test("answers project-unavailable when the serving tab closes before it replies", async(context) => {
    const exporting = Promise.withResolvers<void>();
    await using game = await offlineGame(() => {
      exporting.resolve();

      return Promise.withResolvers<PlayerBundle>().promise;
    });
    game.game.start = await game.create("levels/arena.scene.json");
    const observer = new BroadcastChannel(playChannelName(game.offline));
    context.after(() => observer.close());
    const accepted = Promise.withResolvers<void>();
    observer.addEventListener("message", ({ data }) => {
      if (data.type === PLAY_ACCEPTED) {
        accepted.resolve();
      }
    });
    context.mock.timers.enable({ apis: ["setTimeout"] });

    const pending = game.request("api/game/export");
    await Promise.all([exporting.promise, accepted.promise]);
    game.stop();
    context.mock.timers.tick(PLAY_TIMEOUT_MS);

    await assertRefused(pending, 503, "project-unavailable");
  });
});
