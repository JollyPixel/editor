// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  renderHintChoice,
  withRenderHint
} from "../../src/features/inspector/renderHints.ts";

describe("renderHints", () => {
  test("shows an unset hint as inherited", () => {
    assert.equal(renderHintChoice(undefined), "inherit");
    assert.equal(renderHintChoice(true), "on");
    assert.equal(renderHintChoice(false), "off");
  });

  test("sets one hint and keeps the other", () => {
    assert.deepEqual(
      withRenderHint({ batch: true }, "static", "off"),
      { batch: true, static: false }
    );
  });

  test("drops a hint set back to inherit", () => {
    assert.deepEqual(withRenderHint({ static: true, batch: true }, "static", "inherit"), { batch: true });
    assert.deepEqual(withRenderHint(undefined, "batch", "inherit"), {});
  });
});
