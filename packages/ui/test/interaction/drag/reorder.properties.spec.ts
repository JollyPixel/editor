// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { resolveDropIndex } from "../../../src/interaction/drag/dropIndex.ts";
import { slideOffsets } from "../../../src/interaction/drag/slideOffsets.ts";
import { packCandidates } from "../../helpers/interaction/packedCandidates.ts";

// CONSTANTS
const kPackedLayout = fc
  .record({
    origin: fc.integer({ min: -200, max: 400 }),
    gap: fc.integer({ min: 0, max: 12 }),
    sizes: fc.array(fc.integer({ min: 8, max: 120 }), { minLength: 1, maxLength: 9 })
  })
  .map(({ origin, gap, sizes }) => {
    return {
      gap,
      layout: packCandidates(origin, sizes, [gap])
    };
  });

const kPosition = fc.integer({ min: -400, max: 1600 });

function reordered<T>(
  items: readonly T[],
  from: number,
  insertion: number
): T[] {
  const next = items.filter((_, index) => index !== from);
  const to = insertion > from ? insertion - 1 : insertion;
  next.splice(to, 0, items[from]);

  return next;
}

describe("drag reorder properties", () => {
  test("the drop index lies in [0, n] and never decreases as the pointer moves down", () => {
    fc.assert(
      fc.property(kPackedLayout, kPosition, kPosition, (
        { layout },
        a,
        b
      ) => {
        const low = resolveDropIndex({ position: Math.min(a, b), candidates: layout });
        const high = resolveDropIndex({ position: Math.max(a, b), candidates: layout });

        assert.ok(low >= 0 && high <= layout.length && low <= high);
      })
    );
  });

  test("with a previewed index, the drop index is either kept or the unbiased one", () => {
    fc.assert(
      fc.property(kPackedLayout, kPosition, fc.nat({ max: 10 }), fc.nat({ max: 20 }), (
        { layout },
        position,
        current,
        deadBand
      ) => {
        const raw = resolveDropIndex({ position, candidates: layout });
        const biased = resolveDropIndex({ position, candidates: layout, current, deadBand });

        assert.ok(biased === raw || biased === current);
      })
    );
  });

  test("the slid items sit exactly where the reordered list would pack them", () => {
    fc.assert(
      fc.property(kPackedLayout, fc.nat(), fc.nat(), ({ gap, layout }, rawFrom, rawInsertion) => {
        const from = rawFrom % layout.length;
        const insertion = rawInsertion % (layout.length + 1);
        const offsets = slideOffsets(layout, from, insertion);
        const order = reordered(layout.map((_, index) => index), from, insertion);
        const target = packCandidates(layout[0].start, order.map((index) => layout[index].size), [gap]);

        order.forEach((index, slot) => {
          if (index !== from) {
            assert.strictEqual(layout[index].start + offsets[index], target[slot].start, `item ${index}`);
          }
        });
        assert.strictEqual(offsets[from], 0);
      })
    );
  });
});
