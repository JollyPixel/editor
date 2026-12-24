// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { CornerResizeHandle } from "../src/index.ts";
import {
  firePointer,
  makeTarget,
  track
} from "./mocks.ts";

// CONSTANTS
const kTopLeft = { horizontal: "left", vertical: "top" } as const;

describe("CornerResizeHandle", () => {
  for (
    const [horizontal, vertical, corner, dragToken, clientX, clientY] of [
      ["left", "top", "bottom-right", "nwse", 150, 120],
      ["right", "bottom", "top-left", "nwse", 50, 40],
      ["left", "bottom", "top-right", "nesw", 150, 40],
      ["right", "top", "bottom-left", "nesw", 50, 120]
    ] as const
  ) {
    test(`anchored ${vertical}-${horizontal}, sits ${corner} and grows both axes`, () => {
      const target = makeTarget();
      const crh = new CornerResizeHandle(target, { horizontal, vertical });
      const { events } = track(crh);

      assert.equal(crh.handleElt.className, `resize-handle corner ${corner}`);

      firePointer(crh, "pointerdown", { clientX: 100, clientY: 80 });
      assert.equal(document.documentElement.className, `handle-dragging ${dragToken}`);

      firePointer(crh, "pointermove", { clientX: 100, clientY: 80 });
      firePointer(crh, "pointermove", { clientX, clientY });
      assert.equal(target.style.width, "250px");
      assert.equal(target.style.height, "190px");

      firePointer(crh, "pointerup");
      assert.deepEqual(events, ["dragStart", "drag", "drag", "dragEnd"]);
      assert.equal(document.documentElement.className, "");
    });
  }

  test("appends a handle hidden from assistive tech, and removes it once disposed", () => {
    const target = makeTarget();
    const crh = new CornerResizeHandle(target, kTopLeft);

    assert.equal(crh.targetElt, target);
    assert.equal(crh.handleElt.parentElement, target);
    assert.equal(crh.handleElt.getAttribute("aria-hidden"), "true");
    assert.equal(crh.handleElt.hasAttribute("tabindex"), false);
    assert.equal(crh.handleElt.hasAttribute("role"), false);

    crh.dispose();
    crh.dispose();
    assert.equal(target.children.length, 0);
  });

  test("uses a supplied handle and leaves it in place once disposed", () => {
    const target = makeTarget();
    const handle = document.createElement("div");
    target.append(handle);
    const crh = new CornerResizeHandle(target, { ...kTopLeft, handle });

    assert.equal(crh.handleElt, handle);
    assert.equal(target.children.length, 1);

    crh.dispose();
    assert.equal(handle.parentElement, target);
  });

  test("clamps each axis to its own bounds, and rejects invalid ones", () => {
    const target = makeTarget();
    const crh = new CornerResizeHandle(target, {
      ...kTopLeft,
      minWidth: 120,
      maxWidth: 280,
      minHeight: 100,
      maxHeight: 160
    });
    track(crh);

    firePointer(crh, "pointerdown");
    firePointer(crh, "pointermove", { clientX: 1000, clientY: 1000 });
    assert.equal(target.style.width, "280px");
    assert.equal(target.style.height, "160px");

    firePointer(crh, "pointermove", { clientX: -1000, clientY: -1000 });
    assert.equal(target.style.width, "120px");
    assert.equal(target.style.height, "100px");

    for (const bounds of [{ minWidth: -1 }, { minHeight: -1 }]) {
      assert.throws(() => new CornerResizeHandle(target, { ...kTopLeft, ...bounds }), RangeError);
    }
  });

  test("ignores a secondary button, a hidden target and a disabled handle", () => {
    const target = makeTarget();
    const crh = new CornerResizeHandle(target, kTopLeft);
    const { events } = track(crh);

    firePointer(crh, "pointerdown", { button: 1 });
    assert.deepEqual(events, [], "secondary button");

    target.style.display = "none";
    firePointer(crh, "pointerdown");
    assert.deepEqual(events, [], "hidden target");

    target.style.display = "";
    crh.handleElt.classList.add("disabled");
    firePointer(crh, "pointerdown");
    assert.deepEqual(events, [], "disabled handle");
  });

  test("ends an active drag once disposed", () => {
    const crh = new CornerResizeHandle(makeTarget(), kTopLeft);
    const { events, captured } = track(crh);
    crh.addEventListener("dragEnd", () => firePointer(crh, "pointerdown"), { once: true });
    firePointer(crh, "pointerdown");

    crh.dispose();

    assert.equal(captured.size, 0);
    assert.deepEqual(events, ["dragStart", "dragEnd"]);
    assert.equal(document.documentElement.className, "");
  });
});
