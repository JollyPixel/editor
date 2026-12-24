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
  track
} from "./mocks.ts";

function press(
  { handleElt }: ResizeHandle,
  key: string,
  shiftKey = false
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, shiftKey, cancelable: true });
  handleElt.dispatchEvent(event);

  return event;
}

describe("ResizeHandle pointer drag", () => {
  for (
    const [direction, dragToken, clientX, clientY, width, height] of [
      ["left", "vertical", 150, 90, "250px", ""],
      ["right", "vertical", 50, 90, "250px", ""],
      ["top", "horizontal", 90, 150, "", "200px"],
      ["bottom", "horizontal", 90, 50, "", "200px"]
    ] as const
  ) {
    test(`"${direction}" grows away from its anchored edge, on its own axis`, () => {
      const target = makeTarget();
      const rh = new ResizeHandle(target, { direction });
      track(rh);

      firePointer(rh, "pointerdown", { clientX: 100, clientY: 100 });
      firePointer(rh, "pointermove", { clientX, clientY });

      assert.equal(document.documentElement.className, `handle-dragging ${dragToken}`);
      assert.equal(target.style.width, width);
      assert.equal(target.style.height, height);
    });
  }

  for (const end of ["pointerup", "pointercancel"]) {
    test(`captures the pointer and emits drag events until ${end}`, () => {
      const rh = new ResizeHandle(makeTarget(), { direction: "left" });
      const { events, captured } = track(rh);

      assert.equal(firePointer(rh, "pointerdown").defaultPrevented, true);
      firePointer(rh, "pointerdown", { pointerId: 9 });
      assert.deepEqual([...captured], [7]);

      firePointer(rh, "pointermove");
      firePointer(rh, "pointermove");
      firePointer(rh, end);
      firePointer(rh, "pointermove");

      assert.deepEqual(events, ["dragStart", "drag", "drag", "dragEnd"]);
      assert.equal(captured.size, 0);
      assert.equal(document.documentElement.className, "");

      firePointer(rh, "pointerdown", { pointerId: 9 });
      assert.deepEqual([...captured], [9], "a new drag can start");
    });
  }

  test("ends the drag when disposed, even if the capture is already lost", () => {
    const rh = new ResizeHandle(makeTarget(), { direction: "left" });
    const { events } = track(rh);
    rh.handleElt.releasePointerCapture = () => {
      throw new Error("NotFoundError");
    };
    firePointer(rh, "pointerdown");

    rh.dispose();

    assert.deepEqual(events, ["dragStart", "dragEnd"]);
    assert.equal(document.documentElement.className, "");
  });

  test("stays inert for a dragEnd listener called by dispose", () => {
    const target = makeTarget();
    const rh = new ResizeHandle(target, { direction: "left" });
    const { events, captured } = track(rh);
    rh.addEventListener("dragEnd", () => {
      press(rh, "ArrowRight");
      firePointer(rh, "pointerdown");
    }, { once: true });
    firePointer(rh, "pointerdown");

    rh.dispose();

    assert.deepEqual(events, ["dragStart", "dragEnd"]);
    assert.equal(target.style.width, "");
    assert.equal(captured.size, 0);
  });

  test("clamps to minSize and maxSize", () => {
    const target = makeTarget();
    const rh = new ResizeHandle(target, { direction: "left", minSize: 120, maxSize: 280 });
    track(rh);

    firePointer(rh, "pointerdown", { clientX: 100 });
    firePointer(rh, "pointermove", { clientX: -100 });
    assert.equal(target.style.width, "120px");

    firePointer(rh, "pointermove", { clientX: 500 });
    assert.equal(target.style.width, "280px");
    assert.equal(rh.handleElt.getAttribute("aria-valuenow"), "280");
  });

  test("ignores a secondary button", () => {
    const rh = new ResizeHandle(makeTarget(), { direction: "left" });
    const { events } = track(rh);

    firePointer(rh, "pointerdown", { button: 1 });

    assert.deepEqual(events, []);
  });
});

describe("ResizeHandle keyboard", () => {
  test("steps along its axis by 8px, or 32px with Shift", () => {
    for (
      const [direction, dimension, key, shiftKey, expected] of [
        ["left", "width", "ArrowRight", false, "208px"],
        ["left", "width", "ArrowLeft", false, "192px"],
        ["right", "width", "ArrowLeft", true, "232px"],
        ["right", "width", "ArrowRight", false, "192px"],
        ["top", "height", "ArrowDown", false, "158px"],
        ["top", "height", "ArrowUp", false, "142px"],
        ["bottom", "height", "ArrowUp", false, "158px"],
        ["bottom", "height", "ArrowDown", false, "142px"]
      ] as const
    ) {
      const target = makeTarget();
      const rh = new ResizeHandle(target, { direction });
      const { events } = track(rh);

      assert.equal(press(rh, key, shiftKey).defaultPrevented, true);
      assert.equal(target.style[dimension], expected, `${direction} ${key}`);
      assert.deepEqual(events, ["dragStart", "drag", "dragEnd"]);
    }
  });

  test("leaves other keys to the page", () => {
    const rh = new ResizeHandle(makeTarget(), { direction: "left" });
    const { events } = track(rh);

    for (const key of ["ArrowDown", "Enter"]) {
      assert.equal(press(rh, key).defaultPrevented, false, key);
    }
    assert.deepEqual(events, []);
  });

  test("clamps to maxSize", () => {
    const target = makeTarget();
    const rh = new ResizeHandle(target, { direction: "left", maxSize: 205 });

    press(rh, "ArrowRight");

    assert.equal(target.style.width, "205px");
    assert.equal(rh.handleElt.getAttribute("aria-valuenow"), "205");
  });
});

test("ResizeHandle ignores the pointer and the keyboard while hidden or disabled", () => {
  const target = makeTarget();
  const rh = new ResizeHandle(target, { direction: "left" });
  const { events } = track(rh);

  target.style.display = "none";
  firePointer(rh, "pointerdown");
  press(rh, "ArrowRight");
  assert.deepEqual(events, [], "hidden target");

  target.style.display = "";
  rh.handleElt.classList.add("disabled");
  firePointer(rh, "pointerdown");
  press(rh, "ArrowRight");
  assert.deepEqual(events, [], "disabled handle");
});
