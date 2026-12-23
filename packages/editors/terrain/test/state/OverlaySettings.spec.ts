// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_WALKABLE_SLOPE,
  MAX_WALKABLE_SLOPE
} from "@jolly-pixel/terrain.renderer";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { OverlaySettings } from "#src/state/OverlaySettings.ts";

describe("OverlaySettings", () => {
  test("the overlay and walkable slope come back after a reload, clamped, unknown values replaced", () => {
    const storage = new MemoryStorageAdapter();
    new OverlaySettings(storage).update({ overlay: "slope", walkableSlope: 120 });

    const reloaded = new OverlaySettings(storage).options;
    const replaced = OverlaySettings.parse(JSON.stringify({ overlay: "heat", walkableSlope: "steep" }));

    assert.deepEqual(
      [reloaded.overlay, reloaded.walkableSlope],
      ["slope", MAX_WALKABLE_SLOPE]
    );
    assert.deepEqual(
      [replaced.overlay, replaced.walkableSlope],
      ["none", DEFAULT_WALKABLE_SLOPE]
    );
  });

  test("the LoD distance comes back after a reload, kept within its bounds", () => {
    const storage = new MemoryStorageAdapter();
    new OverlaySettings(storage).update({ lodDistance: 1000 });

    assert.equal(new OverlaySettings(storage).options.lodDistance, 400);
    assert.equal(OverlaySettings.parse(null).lodDistance, 80);
  });

  test("the wireframe stays on after a reload, whatever the overlay, and starts off", () => {
    const storage = new MemoryStorageAdapter();
    const settings = new OverlaySettings(storage);
    settings.update({ wireframe: true });
    settings.update({ overlay: "lod" });

    const reloaded = new OverlaySettings(storage).options;

    assert.deepEqual([reloaded.overlay, reloaded.wireframe], ["lod", true]);
    assert.equal(OverlaySettings.parse(null).wireframe, false);
    assert.equal(OverlaySettings.parse(JSON.stringify({ wireframe: "yes" })).wireframe, false);
  });

  test("the LoD distance becomes the view's leaf range", () => {
    const ranges = OverlaySettings.lodRanges({ ...OverlaySettings.parse(null), lodDistance: 120 });

    assert.equal(ranges.leafRange, 120);
  });

  test("an update that changes nothing emits nothing", () => {
    const settings = new OverlaySettings();
    const overlays: string[] = [];
    settings.subscribe("change", ({ overlay }) => overlays.push(overlay));
    settings.update({ overlay: "none" });
    settings.update({ overlay: "lod" });

    assert.deepEqual(overlays, ["lod"]);
  });
});
