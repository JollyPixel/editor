// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { ResizeHandle } from "../src/index.ts";
import {
  firePointer,
  makeTarget,
  mockSize,
  track
} from "./mocks.ts";

// CONSTANTS
const kSiblings = [
  ["left", "nextElementSibling"],
  ["top", "nextElementSibling"],
  ["right", "previousElementSibling"],
  ["bottom", "previousElementSibling"]
] as const;

function doubleClick(
  { handleElt }: ResizeHandle,
  button = 0
): void {
  handleElt.dispatchEvent(new MouseEvent("dblclick", { button }));
}

describe("ResizeHandle", () => {
  test("rejects an invalid direction, a target without parent and invalid bounds", () => {
    const target = makeTarget();

    assert.throws(
      // @ts-expect-error
      () => new ResizeHandle(target, { direction: "invalid" }),
      /Invalid direction/
    );
    assert.throws(
      () => new ResizeHandle(document.createElement("div"), { direction: "left" }),
      /no parent/
    );
    for (const minSize of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => new ResizeHandle(target, { direction: "left", minSize }),
        { name: "RangeError", message: /^minSize/ },
        `minSize=${minSize}`
      );
    }
    for (const maxSize of [Number.NaN, Number.NEGATIVE_INFINITY, 99]) {
      assert.throws(
        () => new ResizeHandle(target, { direction: "left", minSize: 100, maxSize }),
        { name: "RangeError", message: /^maxSize/ },
        `maxSize=${maxSize}`
      );
    }
  });

  test("inserts a handle on the resized edge, and removes it once disposed", () => {
    for (const [direction, sibling] of kSiblings) {
      const target = makeTarget();
      const foreign = document.createElement("span");
      foreign.className = "resize-handle";
      target.before(document.createElement("div"));
      target.after(foreign);
      const rh = new ResizeHandle(target, { direction });

      assert.equal(rh.direction, direction);
      assert.equal(rh.targetElt, target);
      assert.equal(target[sibling], rh.handleElt, direction);
      assert.equal(rh.handleElt.className, `resize-handle ${direction}`);
      assert.equal(target.parentElement?.children.length, 4);

      rh.dispose();
      rh.dispose();
      assert.equal(rh.handleElt.isConnected, false, direction);
    }
  });

  test("reuses a matching sibling, and leaves it in place once disposed", () => {
    for (const [direction, sibling] of kSiblings) {
      const target = makeTarget();
      const handle = document.createElement("div");
      handle.className = "resize-handle collapsible";
      handle.setAttribute("aria-valuemax", "300");
      target[sibling === "nextElementSibling" ? "after" : "before"](handle);
      const rh = new ResizeHandle(target, { direction });

      assert.equal(rh.handleElt, handle, direction);
      assert.equal(handle.className, `resize-handle ${direction}`);
      assert.equal(handle.hasAttribute("aria-valuemax"), false);

      rh.dispose();
      assert.equal(handle.isConnected, true, direction);
    }
  });

  test("uses a supplied handle, and leaves it inert and in place once disposed", () => {
    const target = makeTarget();
    const handle = document.createElement("button");
    handle.setAttribute("tabindex", "-1");
    target.append(handle);
    const rh = new ResizeHandle(target, { direction: "left", collapsible: true, handle });
    const { events } = track(rh);

    assert.equal(rh.handleElt, handle);
    assert.equal(target.parentElement?.children.length, 1);
    assert.equal(handle.tabIndex, -1);

    rh.dispose();
    handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    doubleClick(rh);
    firePointer(rh, "pointerdown");

    assert.equal(handle.parentElement, target);
    assert.equal(target.style.width, "");
    assert.deepEqual(events, []);
  });

  test("exposes the handle as a focusable separator, without an infinite maximum", () => {
    const { handleElt } = new ResizeHandle(makeTarget(), {
      direction: "left",
      minSize: 100,
      maxSize: 300
    });
    const unbounded = new ResizeHandle(makeTarget(), { direction: "top" }).handleElt;

    assert.equal(handleElt.getAttribute("role"), "separator");
    assert.equal(handleElt.tabIndex, 0);
    assert.deepEqual(
      [handleElt, unbounded].map((element) => ["orientation", "valuemin", "valuemax", "valuenow"].map(
        (name) => element.getAttribute(`aria-${name}`)
      )),
      [
        ["vertical", "100", "300", "200"],
        ["horizontal", "0", null, "150"]
      ]
    );
  });

  for (const [direction, dimension, size] of [["left", "width", "200"], ["top", "height", "150"]] as const) {
    test(`double-click collapses the ${dimension}, then restores it`, () => {
      const target = makeTarget();
      const rh = new ResizeHandle(target, { direction, collapsible: true });
      assert.ok(rh.handleElt.classList.contains("collapsible"));

      doubleClick(rh);
      assert.equal(target.style.display, "none");
      assert.equal(target.style[dimension], "0px");
      assert.equal(rh.handleElt.getAttribute("aria-valuenow"), "0");

      mockSize(target, 0, 0);
      doubleClick(rh);
      assert.equal(target.style.display, "");
      assert.equal(target.style[dimension], `${size}px`);
      assert.equal(rh.handleElt.getAttribute("aria-valuenow"), size);

      doubleClick(rh);
      assert.equal(target.style[dimension], "0px", "the restored size is forgotten");
    });
  }

  test("expands a target that was never collapsed to its minimum", () => {
    for (const minSize of [undefined, 100]) {
      const target = makeTarget();
      mockSize(target, 0, 0);

      doubleClick(new ResizeHandle(target, { direction: "left", collapsible: true, minSize }));

      assert.equal(target.style.display, "");
      assert.equal(target.style.width, `${minSize ?? 0}px`);
    }
  });

  test("ignores a double-click with another button or without the collapsible option", () => {
    const target = makeTarget();

    doubleClick(new ResizeHandle(target, { direction: "left", collapsible: true }), 1);
    assert.equal(target.style.display, "", "secondary button");

    doubleClick(new ResizeHandle(target, { direction: "left" }));
    assert.equal(target.style.display, "", "not collapsible");
  });
});
