// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ViewPreferences } from "../../src/panel/ViewPreferences.ts";
import {
  ViewSettings,
  type ViewSettingsInit
} from "../../src/panel/ViewSettings.ts";
import { createViewCanvas } from "../fixtures/canvas.ts";

// CONSTANTS
const kShown: ViewSettingsInit = {
  showAll: true,
  showRegionLabels: true,
  showSizeLabels: true,
  showGrid: true,
  snapToGrid: true
};

describe("ViewPreferences", () => {
  test("a view changed on the canvas is shown on the next one, the grid size left to the host", () => {
    const preferences = new Preferences();
    const canvas = createViewCanvas(32);
    const followed = new ViewPreferences(preferences);
    followed.follow(canvas);
    followed.follow(canvas);

    new ViewSettings(kShown).applyTo(canvas);
    assert.deepEqual(preferences.overrides("pixel-art"), kShown);

    const next = createViewCanvas(8);
    followed.follow(next);
    assert.deepEqual({ ...ViewSettings.capture(next) }, kShown);
    assert.equal(next.grid.size, 8);

    canvas.grid.visible = false;
    assert.deepEqual(preferences.overrides("pixel-art"), kShown, "a canvas left behind");

    const received = { ...kShown, showAll: false, showGrid: false };
    preferences.receive("pixel-art", received);
    assert.deepEqual({ ...ViewSettings.capture(next) }, received);
    assert.deepEqual(preferences.overrides("pixel-art"), received, "written back");
    assert.equal(canvas.uv.showAll, true);
  });
});
