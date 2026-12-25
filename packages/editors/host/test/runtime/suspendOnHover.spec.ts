// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { suspendOnHover } from "#src/runtime/suspendOnHover.ts";

// CONSTANTS
const kHoverEvent = "canvas-hover-change";

test("suspendOnHover holds the keyboard once while hovering, until stopped", () => {
  const target = new EventTarget();
  let holders = 0;
  const stop = suspendOnHover({
    suspend: () => {
      holders++;

      return () => holders--;
    }
  }, target, kHoverEvent);
  function dispatch(
    detail: unknown
  ): number {
    target.dispatchEvent(new CustomEvent(kHoverEvent, { detail }));

    return holders;
  }

  target.dispatchEvent(new Event(kHoverEvent));
  for (const [detail, expected] of [
    ["over", 0],
    [{ hovering: "true" }, 0],
    [{ hovering: true }, 1],
    [{ hovering: true }, 1],
    [{ hovering: false }, 0],
    [{ hovering: false }, 0],
    [{ hovering: true }, 1]
  ] as const) {
    assert.equal(dispatch(detail), expected, JSON.stringify(detail));
  }

  stop();
  stop();
  assert.equal(holders, 0);
  assert.equal(dispatch({ hovering: true }), 0);
});
