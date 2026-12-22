// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { Track } from "../../../src/core/numeric/track.ts";
import { NumericRange } from "../../../src/core/numeric/NumericRange.ts";

// CONSTANTS
const kTrack = fc
  .record({
    left: fc.integer({ min: -500, max: 2000 }),
    width: fc.integer({ min: 1, max: 1600 }),
    step: fc.constantFrom(1, 5, 0.1, 0.25, 0.01),
    min: fc.integer({ min: -1000, max: 1000 }),
    span: fc.integer({ min: 1, max: 2000 }),
    offGrid: fc.boolean()
  })
  .map(({ left, width, step, min, span, offGrid }) => new Track(
    {
      left,
      width
    },
    new NumericRange({
      step,
      min: offGrid ? min + 0.3 : min,
      max: offGrid ? min + span + 0.3 : min + span
    })
  ));
const kClientX = fc.integer({ min: -1000, max: 4000 });

describe("Track properties", () => {
  test("every pointer position maps to a value inside the bounds", () => {
    fc.assert(
      fc.property(kTrack, kClientX, (track, clientX) => {
        const value = track.valueAt(clientX);
        assert.ok(value !== undefined);

        assert.ok(value >= track.range.min && value <= track.range.max);
      })
    );
  });

  test("moving the pointer right never lowers the value", () => {
    fc.assert(
      fc.property(kTrack, kClientX, kClientX, (track, a, b) => {
        const low = track.valueAt(Math.min(a, b));
        const high = track.valueAt(Math.max(a, b));
        assert.ok(low !== undefined && high !== undefined);
        assert.ok(low <= high);
      })
    );
  });

  test("the track ends reach the bounds, even off the step grid", () => {
    fc.assert(
      fc.property(kTrack, (track) => {
        assert.strictEqual(track.valueAt(track.left), track.range.min);
        assert.strictEqual(track.valueAt(track.left + track.width), track.range.max);
      })
    );
  });

  test("a value from the track is already quantized", () => {
    fc.assert(
      fc.property(kTrack, kClientX, (track, clientX) => {
        const value = track.valueAt(clientX);
        assert.ok(value !== undefined);

        assert.strictEqual(track.range.quantize(value), value);
      })
    );
  });
});
