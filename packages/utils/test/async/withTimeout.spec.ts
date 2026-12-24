// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { withTimeout } from "#src/index.ts";

describe("withTimeout", () => {
  test("resolves with the value in time, leaving no timer behind", async() => {
    assert.equal(
      await withTimeout(Promise.resolve("ready"), 1_000, "too slow"),
      "ready"
    );
    assert.equal(process.getActiveResourcesInfo().includes("Timeout"), false);
  });

  test("rejects with the message when the timeout fires first", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const pending = withTimeout(Promise.race([]), 100, "too slow");

    t.mock.timers.tick(100);

    await assert.rejects(pending, { message: "too slow" });
  });
});
