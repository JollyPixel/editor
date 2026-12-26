// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { contentBoxSize } from "../../src/rendering/contentBoxSize.ts";

describe("Rendering.contentBoxSize", () => {
  it("leaves the padding and border out, as a ResizeObserver content rect does", () => {
    for (const [width, height, style, expected] of [
      [1196.5, 818.25, {}, { width: 1196.5, height: 818.25 }],
      [200, 100, { padding: "4px 8px 6px 2px", border: "1px solid black" }, { width: 188, height: 88 }],
      [0, 0, { padding: "4px" }, { width: 0, height: 0 }]
    ] as const) {
      const element = document.createElement("div");
      Object.assign(element.style, style);
      element.getBoundingClientRect = () => new DOMRect(0, 0, width, height);
      document.body.append(element);

      assert.deepStrictEqual(contentBoxSize(element), expected);
      element.remove();
    }
  });
});
