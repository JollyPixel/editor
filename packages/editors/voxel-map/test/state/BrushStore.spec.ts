// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  BRUSH_MAX_SIZE,
  BRUSH_MIN_SIZE,
  BrushStore
} from "../../src/state/BrushStore.ts";

function storedBrush(
  stored: string
): BrushStore {
  const storage = new MemoryStorageAdapter();
  storage.set("voxel-map:brush", stored);

  return new BrushStore(storage);
}

describe("BrushStore", () => {
  test("rounds and clamps its size, from one to sixteen", () => {
    const brush = new BrushStore();
    assert.deepEqual([BRUSH_MIN_SIZE, BRUSH_MAX_SIZE], [1, 16]);

    for (const [size, expected] of [[16, 16], [40, 16], [-3, 1], [2.6, 3]]) {
      brush.size = size;
      assert.equal(brush.size, expected, `${size}`);
    }
  });

  test("announces each actual change once", () => {
    const brush = new BrushStore();
    const changes: unknown[] = [];
    brush.subscribe("change", ({ size, ghost }) => changes.push([size, ghost]));
    brush.subscribe("suspendedChange", (suspended) => changes.push(suspended));
    assert.deepEqual([brush.ghost, brush.suspended], [false, false]);

    brush.size = BRUSH_MAX_SIZE - 1;
    brush.resize(1);
    brush.resize(1);
    for (const enabled of [true, true, false]) {
      brush.ghost = enabled;
      brush.suspended = enabled;
    }

    assert.deepEqual(changes, [
      [15, false],
      [16, false],
      [16, true],
      true,
      [16, false],
      false
    ]);
  });

  test("falls back field by field on invalid stored options", () => {
    const brush = storedBrush(JSON.stringify({
      size: 99,
      rotationMode: 5,
      mode: "replace",
      pattern: "star",
      ghost: "yes",
      skyRadius: -4
    }));

    assert.deepEqual(
      [brush.size, brush.rotationMode, brush.mode, brush.pattern, brush.ghost, brush.skyRadius],
      [BRUSH_MAX_SIZE, "auto", "replace", "square", false, 0]
    );
  });

  test("starts from the defaults when the stored value is not JSON", () => {
    const brush = storedBrush("{not json");

    assert.equal(brush.size, BRUSH_MIN_SIZE);
    assert.equal(brush.skyRadius, 24);
  });
});
