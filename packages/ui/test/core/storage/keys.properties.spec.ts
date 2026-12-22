// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  deriveKey,
  resolveOrder,
  slugify
} from "../../../src/core/storage/keys.ts";

// CONSTANTS
const kKey = fc.constantFrom<string>("a", "b", "c", "d", "e", "f", "g", "h");
const kStored = fc.array(kKey, { maxLength: 10 });
const kPresent = fc.uniqueArray(kKey, { maxLength: 8 });
const kLabel = fc.string({
  unit: fc.constantFrom(..."Ab z-_.É é ñ 9 ✓ ٣ İ".split("")),
  maxLength: 16
});

function unique(
  keys: readonly string[]
): string[] {
  return [...new Set(keys)];
}

function isSubsequence(
  short: readonly string[],
  long: readonly string[]
): boolean {
  let index = 0;
  for (const key of long) {
    if (key === short[index]) {
      index++;
    }
  }

  return index === short.length;
}

describe("storage keys properties", () => {
  test("a slug is lowercase ascii words joined by dashes, and is its own slug", () => {
    fc.assert(
      fc.property(kLabel, (label) => {
        const slug = slugify(label);

        assert.match(slug, /^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/);
        assert.strictEqual(slugify(slug), slug);
      })
    );
  });

  test("two occurrences of the same label never share a key", () => {
    fc.assert(
      fc.property(kLabel, fc.integer({ min: 1, max: 20 }), fc.integer({ min: 1, max: 20 }), (label, a, b) => {
        fc.pre(a !== b);

        assert.notStrictEqual(deriveKey("JOLLY-PANE", label, a), deriveKey("JOLLY-PANE", label, b));
      })
    );
  });

  test("the resolved order holds every present key once and nothing else", () => {
    fc.assert(
      fc.property(kStored, kPresent, (stored, present) => {
        assert.deepEqual(resolveOrder(stored, present).toSorted(), present.toSorted());
      })
    );
  });

  test("the resolved order keeps the stored order of the keys still present", () => {
    fc.assert(
      fc.property(kStored, kPresent, (stored, present) => {
        const kept = unique(stored).filter((key) => present.includes(key));

        assert.ok(isSubsequence(kept, resolveOrder(stored, present)));
      })
    );
  });

  test("with nothing stored, or the same keys stored, the present order wins", () => {
    fc.assert(
      fc.property(kPresent, (present) => {
        assert.deepEqual(resolveOrder([], present), present);
        assert.deepEqual(resolveOrder(present, present), present);
      })
    );
  });

  test("resolving a resolved order again changes nothing", () => {
    fc.assert(
      fc.property(kStored, kPresent, (stored, present) => {
        const once = resolveOrder(stored, present);

        assert.deepEqual(resolveOrder(once, present), once);
      })
    );
  });

  test("a new key lands right after the key declared before it", () => {
    fc.assert(
      fc.property(kStored, kPresent, (stored, present) => {
        const order = resolveOrder(stored, present);
        for (let index = 1; index < present.length; index++) {
          const key = present[index];
          if (stored.includes(key)) {
            continue;
          }

          assert.strictEqual(order[order.indexOf(key) - 1], present[index - 1], `${key} in ${order}`);
        }
      })
    );
  });
});
