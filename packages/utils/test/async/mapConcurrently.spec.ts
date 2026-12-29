// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  mapConcurrently,
  yieldToEventLoop
} from "#src/index.ts";

describe("mapConcurrently", () => {
  test("keeps the order of the items and never exceeds its concurrency", async() => {
    let running = 0;
    let most = 0;

    const doubled = await mapConcurrently(new Set([1, 2, 3, 4, 5]), 2, async(item) => {
      running += 1;
      most = Math.max(most, running);
      for (let turn = item; turn < 5; turn++) {
        await yieldToEventLoop();
      }
      running -= 1;

      return item * 2;
    });

    assert.deepEqual(doubled, [2, 4, 6, 8, 10]);
    assert.equal(most, 2);
  });

  test("starts no other item after a failure", async() => {
    const started: number[] = [];

    await assert.rejects(
      mapConcurrently([1, 2, 3, 4], 2, async(item) => {
        started.push(item);
        await yieldToEventLoop();
        if (item === 1) {
          throw new Error("offline");
        }
      }),
      /offline/
    );
    await yieldToEventLoop();

    assert.deepEqual(started, [1, 2]);
  });
});
