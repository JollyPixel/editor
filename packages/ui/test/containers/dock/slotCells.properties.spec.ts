// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { slotCells } from "../../../src/containers/dock/slotCells.ts";
import { packCandidates } from "../../helpers/interaction/packedCandidates.ts";

// CONSTANTS
const kSlots = fc
  .record({
    origin: fc.integer({ min: -200, max: 400 }),
    gaps: fc.array(fc.integer({ min: 0, max: 16 }), { minLength: 1, maxLength: 8 }),
    sizes: fc.array(fc.integer({ min: 1, max: 200 }), { minLength: 1, maxLength: 8 }),
    lead: fc.integer({ min: 0, max: 30 }),
    tail: fc.integer({ min: 0, max: 30 }),
    cross: fc.integer({ min: -100, max: 100 }),
    crossSize: fc.integer({ min: 1, max: 600 }),
    axis: fc.constantFrom<"x" | "y">("x", "y")
  })
  .map(({ origin, gaps, sizes, lead, tail, cross, crossSize, axis }) => {
    const candidates = packCandidates(origin + lead, sizes, gaps);
    const last = candidates[candidates.length - 1];
    const length = last.start + last.size + tail - origin;

    return {
      candidates,
      axis,
      bounds: axis === "y" ?
        {
          x: cross,
          y: origin,
          width: crossSize,
          height: length
        } :
        {
          x: origin,
          y: cross,
          width: length,
          height: crossSize
        }
    };
  });

describe("slotCells properties", () => {
  test("the cells tile the bounds end to end, each covering its slot", () => {
    fc.assert(
      fc.property(kSlots, ({ bounds, candidates, axis }) => {
        const cells = slotCells(bounds, candidates, axis);
        const start = axis === "y" ? "y" : "x";
        const size = axis === "y" ? "height" : "width";
        const crossStart = axis === "y" ? "x" : "y";
        const crossSize = axis === "y" ? "width" : "height";

        assert.strictEqual(cells.length, candidates.length);
        assert.strictEqual(cells[0][start], bounds[start]);
        const rect = cells.at(-1);
        assert.ok(rect);
        assert.strictEqual(rect[start] + rect[size], bounds[start] + bounds[size]);
        cells.forEach((cell, index) => {
          assert.strictEqual(cell[crossStart], bounds[crossStart]);
          assert.strictEqual(cell[crossSize], bounds[crossSize]);
          assert.ok(cell[start] <= candidates[index].start);
          assert.ok(cell[start] + cell[size] >= candidates[index].start + candidates[index].size);
          if (index > 0) {
            assert.strictEqual(cell[start], cells[index - 1][start] + cells[index - 1][size]);
          }
        });
      })
    );
  });
});
