// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_LOOP,
  DEFAULT_PHYSICS,
  DEFAULT_VOXELS
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { OfflineGameSettings } from "../../src/project/OfflineGameSettings.ts";
import {
  GAME_CHANGE,
  LAYERS_CHANGE,
  VOXELS_CHANGE
} from "../../src/project/StudioProjectSettings.ts";
import { MOON_SETTINGS } from "../helpers/gameSettings.ts";

// CONSTANTS

describe("OfflineGameSettings", () => {
  test("keeps the default scene, the physics and the loop for the next page of the same project", () => {
    const first = new OfflineGameSettings("offline-kept");
    const changes: string[] = [];
    first.addEventListener(GAME_CHANGE, () => changes.push(first.game.start ?? "none"));

    first.update({ game: { start: "arena" } });
    first.update({ physics: MOON_SETTINGS.physics });
    first.update({ loop: MOON_SETTINGS.loop });
    const next = new OfflineGameSettings("offline-kept");
    const other = new OfflineGameSettings("offline-other");

    assert.deepEqual(changes, ["arena"]);
    assert.equal(next.game.start, "arena");
    assert.deepEqual(next.physics, MOON_SETTINGS.physics);
    assert.deepEqual(next.loop, MOON_SETTINGS.loop);
    assert.equal(other.game.start, null);
  });

  test("keeps the layer names and tells listeners only when they change", () => {
    const first = new OfflineGameSettings("offline-layers");
    let changes = 0;
    first.addEventListener(LAYERS_CHANGE, () => changes++);
    const layers = {
      render: ["World"],
      collision: ["Players"]
    };

    first.update({ layers });
    first.update({ layers });
    first.update({ game: { start: "arena" } });
    const next = new OfflineGameSettings("offline-layers");

    assert.equal(changes, 1);
    assert.deepEqual(next.layers, layers);
  });

  test("keeps the voxel regions and tells listeners only when they change", () => {
    const first = new OfflineGameSettings("offline-voxels");
    let changes = 0;
    first.addEventListener(VOXELS_CHANGE, () => changes++);

    first.update({ voxels: { regions: "xy" } });
    first.update({ voxels: { regions: "xy" } });
    first.update({ game: { start: "arena" } });
    const next = new OfflineGameSettings("offline-voxels");

    assert.equal(changes, 1);
    assert.deepEqual(next.voxels, { regions: "xy" });
  });

  test("starts from the project defaults when the stored record is malformed", () => {
    window.localStorage.setItem("jolly-pixel:offline-game:offline-broken", "{not json");
    const broken = new OfflineGameSettings("offline-broken");
    window.localStorage.setItem(
      "jolly-pixel:offline-game:offline-partial",
      JSON.stringify({
        game: { start: "menu" },
        physics: { engine: "box2d" },
        loop: { fixedFps: 0 },
        voxels: { regions: "diagonal" }
      })
    );
    const partial = new OfflineGameSettings("offline-partial");

    assert.equal(broken.game.start, null);
    assert.deepEqual(broken.physics, DEFAULT_PHYSICS);
    assert.equal(partial.game.start, "menu");
    assert.deepEqual(partial.physics, DEFAULT_PHYSICS);
    assert.deepEqual(broken.loop, DEFAULT_LOOP);
    assert.deepEqual(partial.loop, DEFAULT_LOOP);
    assert.deepEqual(broken.voxels, DEFAULT_VOXELS);
    assert.deepEqual(partial.voxels, DEFAULT_VOXELS);
  });
});
