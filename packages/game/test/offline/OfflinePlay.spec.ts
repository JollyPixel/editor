// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PlayerBundle } from "#src/export/PlayerBundle.ts";
import { OfflinePlayClient } from "#src/offline/OfflinePlayClient.ts";
import {
  PLAY_ACCEPTED,
  PLAY_ROOT,
  PLAY_TIMEOUT_MS,
  playChannelName
} from "#src/offline/protocol.ts";
import { offlineGame } from "../helpers/offlineGame.ts";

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
  test("relays the status, headers and body the tab answers", async() => {
    await using game = await offlineGame();
    await game.create("scripts/Player.ts", "export const speed = 1;");

    const response = await game.request("api/game/modules/scripts/Player.ts.js?revision=older");

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "text/javascript");
    assert.equal(response.headers.get("cache-control"), "private, no-cache");
    assert.equal(await response.text(), "export const speed = 1;");
    await assertRefused(game.request("api/game/?start=missing"), 404, "not-found");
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
