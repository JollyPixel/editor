// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_LOOP,
  DEFAULT_PHYSICS
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { OfflineGameSettings } from "../../src/project/OfflineGameSettings.ts";
import {
  GAME_CHANGE,
  LAYERS_CHANGE
} from "../../src/project/StudioProjectSettings.ts";
import { MOON_SETTINGS } from "../helpers/gameSettings.ts";

describe("OfflineGameSettings", () => {
  test("keeps each section for the next page of the same project, announcing real changes", () => {
    const first = new OfflineGameSettings("offline-kept");
    const changes: string[] = [];
    first.addEventListener(GAME_CHANGE, () => changes.push(first.game.start ?? "none"));
    first.addEventListener(LAYERS_CHANGE, () => changes.push("layers"));
    const layers = {
      render: ["World"],
      collision: ["Players"]
    };

    first.update({ game: { start: "arena" } });
    first.update({ physics: MOON_SETTINGS.physics });
    first.update({ loop: MOON_SETTINGS.loop });
    first.update({ layers });
    first.update({ layers });

    const next = new OfflineGameSettings("offline-kept");
    assert.deepEqual(changes, ["arena", "layers"]);
    assert.equal(next.game.start, "arena");
    assert.deepEqual(next.physics, MOON_SETTINGS.physics);
    assert.deepEqual(next.loop, MOON_SETTINGS.loop);
    assert.deepEqual(next.layers, layers);
    assert.equal(new OfflineGameSettings("offline-other").game.start, null);
  });

  test("follows the settings another tab stores for the same project only", () => {
    const settings = new OfflineGameSettings("offline-shared");
    new OfflineGameSettings("offline-shared").update({ game: { start: "arena" } });
    const [key, other] = ["offline-shared", "offline-other"].map(
      (name) => `jolly-pixel:offline-game:${name}`
    );

    for (const [changed, start] of [[other, null], [key, "arena"]]) {
      window.dispatchEvent(Object.assign(new Event("storage"), { key: changed }));
      assert.equal(settings.game.start, start);
    }
  });

  test("starts from the project defaults for what the stored record malforms", () => {
    for (const [name, stored, start] of [
      ["broken", "{not json", null],
      ["partial", JSON.stringify({
        game: { start: "menu" },
        physics: { ...DEFAULT_PHYSICS, engine: "@acme/physics.jolt" },
        loop: { fixedFps: 0 }
      }), "menu"]
    ] as const) {
      window.localStorage.setItem(`jolly-pixel:offline-game:${name}`, stored);

      const settings = new OfflineGameSettings(name);

      assert.equal(settings.game.start, start);
      assert.deepEqual(settings.physics, DEFAULT_PHYSICS);
      assert.deepEqual(settings.loop, DEFAULT_LOOP);
    }
  });
});
