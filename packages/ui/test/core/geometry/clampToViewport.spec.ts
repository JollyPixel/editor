// Import Node.js Dependencies
import assert from "node:assert/strict";
import test from "node:test";

// Import Internal Dependencies
import { clampToViewport } from "../../../src/core/geometry/clampToViewport.ts";

test("clampToViewport", async(context) => {
  await context.test("keeps a fitting pane fully inside the viewport", () => {
    assert.deepEqual(
      clampToViewport({
        x: 80,
        y: -10,
        rect: {
          width: 30,
          height: 20
        },
        viewport: {
          width: 100,
          height: 100
        }
      }),
      {
        x: 70,
        y: 0
      }
    );
  });
});
