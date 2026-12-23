// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Zoom } from "#src/rendering/Zoom.ts";

function readState(
  zoom: Zoom
): [number, number, boolean] {
  return [zoom.value, zoom.target, zoom.isAnimating];
}

describe("Zoom options", () => {
  test("defaults to 4 within 1 and 32, with a 0.25 step and 50 ms of smoothing", () => {
    const zoom = new Zoom();
    assert.deepEqual(readState(zoom), [4, 4, false]);
    assert.deepEqual([zoom.min, zoom.max, zoom.sensitivity, zoom.smoothing], [1, 32, 0.25, 50]);
  });

  test("clamps its values and rejects reversed bounds", () => {
    assert.throws(() => new Zoom({ min: 4, max: 2 }), /Max zoom.*can't be under min zoom/);
    const zoom = new Zoom({ default: 100, max: 8, sensitivity: -1, smoothing: -1 });
    assert.deepEqual(readState(zoom), [8, 8, false]);
    assert.deepEqual([zoom.sensitivity, zoom.smoothing], [0.01, 0]);
    zoom.sensitivity = 0.5;
    zoom.smoothing = 20;
    assert.deepEqual([zoom.sensitivity, zoom.smoothing], [0.5, 20]);
    zoom.sensitivity = -5;
    zoom.smoothing = -5;
    assert.deepEqual([zoom.sensitivity, zoom.smoothing], [0.01, 0]);
  });
});

describe("Zoom steps", () => {
  test("a notch multiplies the zoom by the sensitivity, halved at max", () => {
    const cases: [string, ConstructorParameters<typeof Zoom>[0], number, number][] = [
      ["in, at min", { default: 1 }, -100, 1.25],
      ["out, at max", { default: 2, min: 0.25, max: 2 }, 100, 2 / 1.125],
      ["snapped to a whole level", { default: 2.95 }, -1, 3],
      ["not snapped below 1", { default: 0.5, min: 0.25, max: 0.5 }, 100, 0.5 / 1.125],
      ["nothing", { default: 5 }, 0, 5],
      ["clamped to min", { default: 1 }, 100, 1],
      ["clamped to max", { default: 32 }, -100, 32],
      ["equal bounds", { default: 2, min: 2, max: 2 }, -100, 2]
    ];
    for (const [name, options, delta, expected] of cases) {
      const zoom = new Zoom({ ...options, smoothing: 0 });
      const target = zoom.applyDelta(delta);
      assert.ok(Math.abs(target - expected) < 1e-9, `${name}: ${target}`);
      assert.deepEqual(readState(zoom), [target, target, false], name);
    }
  });

  test("small deltas accumulate past a whole level", () => {
    const zoom = new Zoom({ smoothing: 0 });
    zoom.applyDelta(-1);
    assert.equal(zoom.value, 4);
    for (let notch = 0; notch < 20; notch++) {
      zoom.applyDelta(-1);
    }
    assert.ok(zoom.value > 4);
  });

  test("applyScale multiplies the zoom, clamped, and ignores a scale that is not positive", () => {
    const zoom = new Zoom({ max: 10, smoothing: 0 });
    for (const [scale, expected] of [[1.5, 6], [0, 6], [-2, 6], [NaN, 6], [4, 10]]) {
      assert.equal(zoom.applyScale(scale), expected, `${scale}`);
      assert.equal(zoom.value, expected, `${scale}`);
    }
  });
});

describe("Zoom easing", () => {
  test("update moves the value toward the target until it settles", () => {
    const zoom = new Zoom();
    assert.equal(zoom.update(16), false);
    const target = zoom.applyDelta(-100);
    assert.deepEqual(readState(zoom), [4, target, true]);
    assert.equal(zoom.update(-5), true);
    assert.ok(Math.abs(zoom.value - 4) < 1e-9, "time never runs backwards");
    assert.equal(zoom.update(50), true);
    assert.ok(Math.abs(Math.log(zoom.value / target) - (Math.log(4 / target) / Math.E)) < 1e-9);
    assert.equal(zoom.update(1000), false);
    assert.deepEqual(readState(zoom), [target, target, false]);
  });

  test("settle and a removed smoothing end the animation on its target", () => {
    for (const end of [
      (zoom: Zoom) => zoom.settle(),
      (zoom: Zoom) => {
        zoom.smoothing = 0;
      }
    ]) {
      const zoom = new Zoom();
      const target = zoom.applyDelta(100);
      end(zoom);
      assert.deepEqual(readState(zoom), [target, target, false]);
    }
  });

  test("jumpTo lands on a clamped level at once and ignores one that is not positive", () => {
    const zoom = new Zoom({ max: 16 });
    zoom.applyDelta(-100);
    zoom.jumpTo(40);
    zoom.jumpTo(0);
    assert.deepEqual(readState(zoom), [16, 16, false]);
  });
});
