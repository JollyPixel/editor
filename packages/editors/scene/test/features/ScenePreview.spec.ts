// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ScenePreview } from "../../src/features/preview/ScenePreview.ts";
import { SCENE_PREFERENCES } from "../../src/preferences.ts";

function createPreview() {
  const preferences = new Preferences();
  const preview = new ScenePreview(preferences);
  const restarts: (readonly string[] | null)[] = [];
  let changes = 0;
  preview.subscribe("restart", (actorIds) => restarts.push(actorIds));
  preview.subscribe("change", () => changes++);

  return {
    preferences,
    preview,
    restarts,
    changes: () => changes
  };
}

describe("ScenePreview", () => {
  test("runs by default and follows the preview preference", () => {
    const { preferences, preview, restarts } = createPreview();
    assert.equal(preview.playing, true);

    preview.stop();
    assert.equal(preferences.values(SCENE_PREFERENCES).preview, false);
    assert.equal(preview.running, false);
    assert.equal(preview.previews("platform"), false);

    preview.play();
    assert.equal(preferences.values(SCENE_PREFERENCES).preview, true);
    assert.equal(preview.playing, true);
    assert.deepEqual(restarts, [null, null]);
  });

  test("pauses and resumes without restarting", () => {
    const { preview, restarts, changes } = createPreview();

    preview.pause();
    assert.equal(preview.paused, true);
    assert.equal(preview.playing, false);
    preview.pause();
    assert.equal(changes(), 1);

    preview.play();
    assert.equal(preview.playing, true);
    assert.equal(changes(), 2);
    assert.deepEqual(restarts, []);
  });

  test("pauses only while running, and plays unpaused after a stop", () => {
    const { preview } = createPreview();
    preview.pause();

    preview.stop();
    assert.equal(preview.paused, false);
    preview.pause();
    assert.equal(preview.paused, false);

    preview.play();
    assert.equal(preview.playing, true);
  });

  test("holds the given actors and restarts the ones whose hold changed", () => {
    const { preview, restarts } = createPreview();

    preview.hold(["platform"]);
    preview.hold(["platform", "door"]);
    preview.hold(["door"]);
    preview.hold(["door"]);

    assert.equal(preview.previews("platform"), true);
    assert.equal(preview.previews("door"), false);
    assert.deepEqual(restarts, [["platform"], ["door"], ["platform"]]);
  });

  test("restarts nothing while stopped", () => {
    const { preview, restarts } = createPreview();
    preview.stop();
    restarts.length = 0;

    preview.hold(["platform"]);

    assert.deepEqual(restarts, []);
  });

  test("stops following the preference once disposed", () => {
    const { preferences, preview } = createPreview();

    preview.dispose();
    preferences.update(SCENE_PREFERENCES, { preview: false });

    assert.equal(preview.running, true);
  });
});
