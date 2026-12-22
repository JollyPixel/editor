// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { SampleRing } from "../../../src/metrics/monitors/SampleRing.ts";

// CONSTANTS
type RingOperation =
  | {
    kind: "push";
    value: number;
    limit: number;
  }
  | {
    kind: "reset";
    value: number;
  };

const kValue = fc.double({ min: -1e6, max: 1e6, noNaN: true });
const kOperation: fc.Arbitrary<RingOperation> = fc.oneof(
  {
    weight: 12,
    arbitrary: fc.record({
      kind: fc.constant("push" as const),
      value: kValue,
      limit: fc.oneof(
        fc.integer({ min: 0, max: 300 }),
        fc.double({ min: 0, max: 300, noNaN: true })
      )
    })
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant("reset" as const),
      value: kValue
    })
  }
);

describe("SampleRing properties", () => {
  test("the ring holds the newest samples, as many as the limit rounded up", () => {
    fc.assert(
      fc.property(fc.array(kOperation, { maxLength: 600 }), (operations) => {
        const ring = new SampleRing();
        let model: number[] = [];
        for (const operation of operations) {
          if (operation.kind === "reset") {
            ring.reset(operation.value);
            model = [operation.value];
            continue;
          }

          ring.push(operation.value, operation.limit);
          model.push(operation.value);
          model = model.slice(Math.max(0, model.length - Math.ceil(operation.limit)));
        }

        assert.strictEqual(ring.length, model.length);
        assert.deepEqual(Array.from({ length: ring.length }, (_, index) => ring.at(index)), model);
        if (model.length > 0) {
          assert.strictEqual(ring.min(), Math.min(...model));
          assert.strictEqual(ring.max(), Math.max(...model));
        }
      })
    );
  });
});
