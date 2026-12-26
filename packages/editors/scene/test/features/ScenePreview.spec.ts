// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ScenePreview } from "#src/features/preview/ScenePreview.ts";
import { SCENE_PREFERENCES } from "#src/preferences.ts";

function createPreview() {
  const preferences = new Preferences();
  const preview = new ScenePreview(preferences);
  const events: unknown[] = [];
  preview.subscribe("restart", (actorIds) => events.push(actorIds));
  preview.subscribe("change", () => events.push("change"));

  return {
    preferences,
    preview,
    events,
    restarts: () => events.filter((event) => event !== "change")
  };
}

describe("ScenePreview", () => {
  test("runs by default and follows the preview preference until disposed", () => {
    const { preferences, preview, restarts } = createPreview();
    assert.equal(preview.playing, true);

    preview.stop();
    assert.equal(preferences.values(SCENE_PREFERENCES).preview, false);
    assert.deepEqual([preview.running, preview.previews("platform")], [false, false]);
    preview.hold(["platform"]);
    preview.hold([]);
    assert.deepEqual(restarts(), [null]);

    preview.play();
    assert.equal(preferences.values(SCENE_PREFERENCES).preview, true);
    assert.equal(preview.playing, true);
    assert.deepEqual(restarts(), [null, null]);

    preview.dispose();
    preferences.update(SCENE_PREFERENCES, { preview: false });
    assert.equal(preview.running, true);
  });

  test("pauses once and resumes without restarting, only while running", () => {
    const { preview, events } = createPreview();

    preview.pause();
    preview.pause();
    assert.deepEqual([preview.paused, preview.playing, events], [true, false, ["change"]]);
    preview.play();
    assert.deepEqual([preview.playing, events], [true, ["change", "change"]]);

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

    for (const held of [["platform"], ["platform", "door"], ["door"], ["door"]]) {
      preview.hold(held);
    }

    assert.deepEqual([preview.previews("platform"), preview.previews("door")], [true, false]);
    assert.deepEqual(restarts(), [["platform"], ["door"], ["platform"]]);
  });
});
