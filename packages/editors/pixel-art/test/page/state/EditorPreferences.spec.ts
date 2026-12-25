// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Preferences,
  type PreferencesOptions
} from "@jolly-pixel/preferences";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  EditorPreferences,
  MODE_STORAGE_KEY,
  type RampSpaceTarget
} from "../../../page/src/state/EditorPreferences.ts";
import { createViewCanvas } from "../../fixtures/canvas.ts";

function open(
  options?: PreferencesOptions
) {
  const preferences = new Preferences(options);
  const panel: RampSpaceTarget = { rampSpace: "oklab" };
  const canvas = createViewCanvas();
  const editor = new EditorPreferences(new MemoryStorageAdapter(), preferences, panel);
  editor.activate(canvas);

  return {
    preferences,
    panel,
    canvas,
    editor
  };
}

describe("EditorPreferences", () => {
  test("restores the mode from the browser, paint when it is unknown", () => {
    const storage = new MemoryStorageAdapter();
    function boot(): EditorPreferences {
      return new EditorPreferences(storage, new Preferences(), { rampSpace: "oklab" });
    }

    boot().mode = "uv";
    assert.equal(boot().mode, "uv");
    storage.set(MODE_STORAGE_KEY, "unknown");
    assert.equal(boot().mode, "paint");
  });

  test("shows the canvas as the preferences say", () => {
    const { canvas } = open({
      overrides: [["pixel-art", { showSizeLabels: true, showGrid: true }]]
    });

    assert.deepEqual(
      [canvas.uv.showAll, canvas.uv.showSizeLabels, canvas.grid.visible, canvas.grid.size],
      [false, true, true, 16]
    );
  });

  test("grid changes on the active canvas are restored on the next canvas", () => {
    const { canvas, editor } = open();
    canvas.grid.visible = true;
    canvas.grid.snap = true;
    canvas.grid.size = 32;

    const next = createViewCanvas();
    editor.activate(next);
    canvas.grid.size = 8;

    assert.deepEqual(
      [next.grid.visible, next.grid.snap, next.grid.size],
      [true, true, 32]
    );
  });

  test("follows a change made in the Settings tab without writing it back", () => {
    const { preferences, panel, canvas } = open();
    const received = { showGrid: true, gridSize: 8, rampSpace: "srgb" };

    preferences.receive("pixel-art", received);

    assert.deepEqual([canvas.grid.visible, canvas.grid.size, panel.rampSpace], [true, 8, "srgb"]);
    assert.deepEqual(preferences.overrides("pixel-art"), received);
  });
});
