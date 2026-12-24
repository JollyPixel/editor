// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { RuntimeSessionSettings } from "../../src/session/RuntimeSessionSettings.ts";
import {
  createRuntime,
  mount
} from "../helpers/createRuntime.ts";
import { fakeObservers } from "../helpers/fakeObservers.ts";

describe("attachRuntimeSession", () => {
  for (const [focusCanvas, onClick, onPointerEnter] of [
    [undefined, true, false],
    [false, false, false],
    ["viewport", false, true]
  ] as const) {
    test(`focusCanvas: ${focusCanvas} focuses the canvas and swallows its keypresses until stopped`, (t) => {
      const { canvas, runtime } = createRuntime(t, { focusCanvas });
      const field = mount(t, document.createElement("button"));
      function refocuses(act: () => void): boolean {
        field.focus();
        act();

        return document.activeElement === canvas;
      }
      function swallowsKeypress(): boolean {
        return !canvas.dispatchEvent(new KeyboardEvent("keypress", { cancelable: true }));
      }
      function click(): void {
        field.click();
      }
      function enter(): void {
        canvas.dispatchEvent(new window.Event("pointerenter"));
      }

      assert.equal(refocuses(() => runtime.start()), true);
      assert.equal(swallowsKeypress(), true);
      assert.equal(refocuses(click), onClick);
      assert.equal(refocuses(enter), onPointerEnter);

      runtime.stop();
      assert.equal(swallowsKeypress(), false);
      assert.equal(refocuses(click), false);
      assert.equal(refocuses(enter), false);
    });
  }

  test("focusHint shows a passive hint at the top center while the canvas has no focus", (t) => {
    const { canvas, runtime } = createRuntime(t, { focusHint: true });
    runtime.start();
    const hint = runtime.overlay.element.querySelector<HTMLElement>("[aria-hidden=true]");
    const slot = hint?.parentElement;
    assert.ok(hint && slot);

    assert.equal(hint.textContent, "Click to focus");
    assert.deepEqual([hint.hidden, hint.style.opacity], [true, "0"]);
    assert.deepEqual([slot.style.top, slot.style.left], ["12px", "50%"]);
    assert.deepEqual([slot.style.pointerEvents, hint.style.pointerEvents], ["none", "none"]);
    canvas.blur();
    assert.deepEqual([hint.hidden, hint.style.opacity], [false, "1"]);
    canvas.focus();
    assert.equal(hint.hidden, true);

    runtime.stop();
    canvas.blur();
    assert.equal(hint.hidden, true);
    assert.equal(runtime.overlay.element.childElementCount, 0);
  });

  test("focusHint takes a copy of its options and mounts nothing by default", (t) => {
    const focusHint = { position: "bottom-left", inset: 24, text: "Focus me" } as const;
    const options = { focusHint: { ...focusHint, text: "Focus me" } };
    const { runtime } = createRuntime(t, options);
    options.focusHint.text = "Changed";
    runtime.start();
    const slot = runtime.overlay.element.querySelector("div");
    assert.ok(slot);

    assert.equal(slot.textContent, "Focus me");
    assert.deepEqual([slot.style.left, slot.style.bottom], ["24px", "24px"]);
    const settings = new RuntimeSessionSettings(options);
    assert.ok(Object.isFrozen(settings) && Object.isFrozen(settings.focusHint));

    for (const disabled of [undefined, false]) {
      const { runtime: bare } = createRuntime(t, { focusHint: disabled });
      bare.start();
      assert.equal(bare.overlay.element.childElementCount, 0);
    }
  });

  for (const renderOnDemand of [true, false]) {
    test(`page activity invalidates the loop: ${renderOnDemand}, with the same renderOnDemand`, (t) => {
      const query = new EventTarget();
      t.mock.method(window, "matchMedia", () => query as MediaQueryList);
      const { canvas, runtime } = createRuntime(t, { renderOnDemand });
      const resizes = fakeObservers(t, window, "ResizeObserver");
      const wake = t.mock.method(runtime.loop, "invalidate");
      runtime.start();
      function act(): void {
        for (const type of [
          "keydown", "keyup", "pointerdown", "pointermove", "pointerup",
          "pointercancel", "wheel", "dragover", "dragleave", "drop"
        ]) {
          canvas.dispatchEvent(new window.Event(type));
        }
        for (const type of ["resize", "focus", "blur", "gamepadconnected"]) {
          window.dispatchEvent(new window.Event(type));
        }
        query.dispatchEvent(new Event("change"));
        query.dispatchEvent(new Event("change"));
        for (const observer of resizes) {
          observer.notify();
        }
      }

      act();
      const expected = renderOnDemand ? 17 : 0;
      assert.equal(wake.mock.callCount(), expected);

      runtime.stop();
      act();
      assert.equal(wake.mock.callCount(), expected);
    });
  }

  test("renderOnDemand follows the size of the canvas parent, or of a detached canvas", (t) => {
    const { canvas, runtime } = createRuntime(t, { renderOnDemand: true });
    const resizes = fakeObservers(t, window, "ResizeObserver");
    for (const expected of [document.body, canvas]) {
      runtime.start();
      assert.deepEqual([...resizes].map(({ options }) => options === expected), [true]);
      runtime.stop();
      canvas.remove();
    }
  });

  test("renderOnDemand starts in a document without a window", (t) => {
    const { canvas, runtime } = createRuntime(t, { renderOnDemand: true });
    document.implementation.createHTMLDocument().body.append(canvas);
    const wake = t.mock.method(runtime.loop, "invalidate");
    runtime.start();

    canvas.dispatchEvent(new window.Event("keydown", { bubbles: true }));
    assert.equal(wake.mock.callCount(), 0);
  });

  test("suspendWhenHidden follows the canvas visibility from the first frame on", async(t) => {
    const observers = fakeObservers(t, globalThis, "IntersectionObserver");
    const { runtime, source } = createRuntime(t, { suspendWhenHidden: true });
    runtime.start();
    runtime.stop();
    await setImmediate();
    assert.equal(observers.size, 0);

    runtime.start();
    assert.equal(observers.size, 0);
    await setImmediate();
    const [observer] = observers;
    observer.notify({ isIntersecting: false });
    assert.equal(source.running, false);
    observer.notify({ isIntersecting: true });
    assert.equal(source.running, true);

    runtime.stop();
    assert.equal(observers.size, 0);
    const { runtime: other } = createRuntime(t);
    other.start();
    await setImmediate();
    assert.equal(observers.size, 0);
  });
});
