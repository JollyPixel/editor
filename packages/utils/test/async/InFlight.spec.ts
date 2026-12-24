// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InFlight } from "#src/index.ts";

describe("InFlight", () => {
  test("shares one run between concurrent callers of a key, until it settles", async() => {
    const inFlight = new InFlight<number>();
    let runs = 0;
    async function work() {
      return ++runs;
    }

    const results = await Promise.all([
      inFlight.run("a", work),
      inFlight.run("a", work),
      inFlight.run("b", work)
    ]);
    assert.deepEqual(results, [1, 1, 2]);

    await assert.rejects(
      inFlight.run("a", () => Promise.reject(new Error("offline"))),
      /offline/
    );
    assert.equal(await inFlight.run("a", work), 3);
  });
});
