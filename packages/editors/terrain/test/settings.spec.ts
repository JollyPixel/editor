// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_WALKABLE_SLOPE,
  HEIGHT_RANGE,
  MAX_WALKABLE_SLOPE
} from "@jolly-pixel/terrain.renderer";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  OverlaySettings,
  type OverlayOptions
} from "#src/state/OverlaySettings.ts";
import {
  BRUSH_SIZE,
  SculptSettings,
  TERRACE_STEP,
  type SculptOptions
} from "#src/state/SculptSettings.ts";

// CONSTANTS
const kSculptDefaults: SculptOptions = {
  tool: "raise",
  size: 8,
  strength: 0.25,
  paintStrength: 0.5,
  falloff: "smooth",
  spacing: 0.25,
  flattenTarget: "press",
  flattenHeight: 0,
  terraceStep: 2,
  terraceSharpness: 0.5,
  holeMode: "cut",
  chunkMode: "add",
  chunkTier: 2
};
const kOverlayDefaults: OverlayOptions = {
  overlay: "none",
  walkableSlope: DEFAULT_WALKABLE_SLOPE,
  lodDistance: 80,
  wireframe: false
};

describe("SculptSettings", () => {
  test("stored settings come back after a reload, clamped", () => {
    const storage = new MemoryStorageAdapter();
    const kept: Partial<SculptOptions> = {
      tool: "flatten",
      falloff: "sharp",
      strength: 0.7,
      flattenTarget: "fixed",
      holeMode: "fill",
      chunkMode: "remove",
      chunkTier: 4
    };
    const settings = new SculptSettings(storage);
    settings.update({ ...kept, size: 500, flattenHeight: -9000, terraceStep: 1000, terraceSharpness: 1.5 });
    settings.preview({ size: 3 });

    assert.equal(settings.options.size, 3);
    assert.deepEqual({ ...new SculptSettings(storage).options }, {
      ...kSculptDefaults,
      ...kept,
      size: BRUSH_SIZE.max,
      flattenHeight: HEIGHT_RANGE.min,
      terraceStep: TERRACE_STEP.max,
      terraceSharpness: 1
    });
  });

  test("unknown values are replaced by the defaults", () => {
    const stored = JSON.stringify({
      tool: "dig",
      strength: "high",
      spacing: -1,
      flattenTarget: "peak",
      holeMode: "dig",
      chunkMode: "grow",
      chunkTier: 3
    });

    assert.deepEqual({ ...SculptSettings.parse(stored) }, { ...kSculptDefaults, spacing: 0.05 });
    assert.deepEqual({ ...SculptSettings.parse("{not json") }, kSculptDefaults);
  });
});

describe("OverlaySettings", () => {
  test("stored options come back after a reload, clamped, with unknown values replaced", () => {
    const storage = new MemoryStorageAdapter();
    const settings = new OverlaySettings(storage);
    settings.update({ wireframe: true });
    settings.update({ overlay: "slope", walkableSlope: 120, lodDistance: 1000 });

    assert.deepEqual({ ...new OverlaySettings(storage).options }, {
      overlay: "slope",
      walkableSlope: MAX_WALKABLE_SLOPE,
      lodDistance: 400,
      wireframe: true
    });
    const unknown = JSON.stringify({ overlay: "heat", walkableSlope: "steep", wireframe: "yes" });
    assert.deepEqual({ ...OverlaySettings.parse(unknown) }, kOverlayDefaults);
    assert.deepEqual({ ...OverlaySettings.parse(null) }, kOverlayDefaults);
  });

  test("the LoD distance becomes the view's leaf range", () => {
    assert.equal(OverlaySettings.lodRanges({ ...kOverlayDefaults, lodDistance: 120 }).leafRange, 120);
  });
});

test("an update that changes nothing emits nothing", () => {
  const changes: unknown[] = [];
  const sculpt = new SculptSettings();
  sculpt.subscribe("change", ({ size }) => changes.push(size));
  sculpt.update({ size: 8 });
  sculpt.update({ size: 12 });
  const overlay = new OverlaySettings();
  overlay.subscribe("change", (options) => changes.push(options.overlay));
  overlay.update({ overlay: "none" });
  overlay.update({ overlay: "lod" });

  assert.deepEqual(changes, [12, "lod"]);
});
