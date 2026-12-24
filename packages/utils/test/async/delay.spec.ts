// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  delay,
  yieldToEventLoop
} from "#src/index.ts";

describe("delay", () => {
  test("resolves once the delay has elapsed, at once without one", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let resolved = false;
    const waiting = delay(100).then(() => {
      resolved = true;
    });

    t.mock.timers.tick(99);
    await delay(0);
    assert.equal(resolved, false);

    t.mock.timers.tick(1);
    await waiting;
  });
});

describe("yieldToEventLoop", () => {
  for (const immediate of [setImmediate, undefined]) {
    test(`lets queued callbacks run ${immediate ? "with" : "without"} setImmediate`, async(t) => {
      t.mock.property(globalThis, "setImmediate", immediate as typeof setImmediate);
      let ran = false;
      (immediate ?? setTimeout)(() => {
        ran = true;
      });

      await yieldToEventLoop();

      assert.equal(ran, true);
    });
  }
});
