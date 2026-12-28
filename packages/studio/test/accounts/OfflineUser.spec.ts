// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PLAY_RESPONSE,
  parsePlayRequest,
  playChannelName,
  type PlayReply
} from "@jolly-pixel/game";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { OfflineUser } from "../../src/accounts/OfflineUser.ts";
import { OfflineGameSettings } from "../../src/project/OfflineGameSettings.ts";

// CONSTANTS
const kNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function offlineUser(
  name: string
): OfflineUser {
  return new OfflineUser(new Preferences(), new OfflineGameSettings(name));
}

afterEach(() => {
  if (kNavigator !== undefined) {
    Object.defineProperty(globalThis, "navigator", kNavigator);
  }
});

describe("OfflineUser", () => {
  test("plays its own session only where a service worker can serve it", () => {
    assert.equal(offlineUser("game-1").playTarget, null);

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        serviceWorker: {}
      }
    });
    const user = offlineUser("game-1");
    assert.deepEqual(user.playTarget, {
      project: user.game,
      query: { offline: "game-1" }
    });
  });

  test("downloads the game the tab serving the project exports", async(context) => {
    const paths: string[] = [];
    const host = new BroadcastChannel(playChannelName("exported"));
    context.after(() => host.close());
    host.addEventListener("message", ({ data }) => {
      const request = parsePlayRequest(data);
      if (request === undefined) {
        return;
      }

      paths.push(request.path);
      host.postMessage({
        type: PLAY_RESPONSE,
        id: request.id,
        status: 200,
        contentType: "application/zip",
        cacheControl: "no-store",
        body: new TextEncoder().encode("PK")
      } satisfies PlayReply);
    });

    const { fileName, blob } = await offlineUser("exported").exportGame("all");

    assert.deepEqual(paths, ["api/game/export?assets=all"]);
    assert.equal(fileName, "game.zip");
    assert.equal(blob.type, "application/zip");
    assert.equal(await blob.text(), "PK");
  });
});
