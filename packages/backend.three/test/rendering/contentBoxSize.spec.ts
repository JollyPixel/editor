// Import Node.js Dependencies
import {
  afterEach,
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { contentBoxSize } from "../../src/rendering/contentBoxSize.ts";

function laidOut(
  width: number,
  height: number,
  style: Partial<CSSStyleDeclaration> = {}
): HTMLElement {
  const element = document.createElement("div");
  Object.assign(element.style, style);
  element.getBoundingClientRect = () => new DOMRect(0, 0, width, height);
  document.body.append(element);

  return element;
}

describe("Rendering.contentBoxSize", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("keeps the fractional size of an element without padding or border", () => {
    assert.deepStrictEqual(contentBoxSize(laidOut(1196.5, 818.25)), {
      width: 1196.5,
      height: 818.25
    });
  });

  it("leaves the padding and border out, as a ResizeObserver content rect does", () => {
    const element = laidOut(200, 100, {
      padding: "4px 8px 6px 2px",
      border: "1px solid black"
    });

    assert.deepStrictEqual(contentBoxSize(element), {
      width: 188,
      height: 88
    });
  });

  it("is empty for an element that is not laid out", () => {
    assert.deepStrictEqual(contentBoxSize(document.createElement("div")), {
      width: 0,
      height: 0
    });
  });
});
