// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { dispatchTag } from "../../src/facade/dispatch.ts";

describe("dispatchTag: easing", () => {
  test("dispatches an easing to jolly-easing", () => {
    assert.equal(
      dispatchTag({ type: "quad", direction: "out" }),
      "jolly-easing"
    );
  });

  test("keeps an object with an unknown easing type out of jolly-easing", () => {
    assert.throws(() => dispatchTag({ type: "wobble" }), TypeError);
  });
});
