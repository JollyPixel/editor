// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import {
  OverlayLayer,
  type OverlayLayerOptions
} from "../../src/overlay/OverlayLayer.ts";
import { mount } from "../helpers/createRuntime.ts";
import { fakeObservers } from "../helpers/fakeObservers.ts";

function createLayer(
  t: TestContext,
  options?: OverlayLayerOptions
) {
  const canvas = mount(t, document.createElement("canvas"));
  const layer = new OverlayLayer(canvas, options);
  t.after(() => layer.dispose());

  return { canvas, layer };
}

describe("OverlayLayer", () => {
  test("fills a container given as an element or a selector, without tracking", (t) => {
    const observers = fakeObservers(t, window, "ResizeObserver");
    const container = mount(t, document.createElement("section"));
    container.id = "viewport";

    for (const target of [container, "#viewport"]) {
      const { layer } = createLayer(t, { container: target });
      const { position, top, right, bottom, left } = layer.element.style;

      assert.equal(layer.element.parentElement, container);
      assert.deepEqual([position, top, right, bottom, left], ["absolute", "0px", "0px", "0px", "0px"]);
    }
    assert.equal(observers.size, 0);
    assert.throws(() => createLayer(t, { container: "#missing" }), /"#missing" was found/);
  });

  test("tracks the canvas rectangle until disposed", (t) => {
    const observers = fakeObservers(t, window, "ResizeObserver");
    const { canvas, layer } = createLayer(t);
    const { style } = layer.element;
    assert.equal(style.position, "fixed");
    assert.equal(style.pointerEvents, "none");

    let x = 0;
    canvas.getBoundingClientRect = () => new DOMRect(++x, 20, 300, 40);
    const [observer] = observers;
    observer.notify();
    assert.deepEqual(
      [style.left, style.top, style.width, style.height],
      ["1px", "20px", "300px", "40px"]
    );
    window.dispatchEvent(new window.Event("resize"));
    assert.equal(style.left, "2px");
    canvas.dispatchEvent(new window.Event("scroll"));
    assert.equal(style.left, "3px");

    layer.dispose();
    window.dispatchEvent(new window.Event("resize"));
    canvas.dispatchEvent(new window.Event("scroll"));
    assert.equal(x, 3);
    assert.equal(observers.size, 0);
    assert.equal(layer.element.isConnected, false);
  });

  test("mounts content in a passive top-left slot by default", (t) => {
    const { layer } = createLayer(t);
    const content = document.createElement("span");
    const mounted = layer.mount(content);
    const slot = content.parentElement;
    assert.ok(slot);

    assert.equal(slot.parentElement, layer.element);
    const { position, top, left, pointerEvents, maxWidth, maxHeight } = slot.style;
    assert.deepEqual([position, top, left, pointerEvents], ["absolute", "8px", "8px", "none"]);
    assert.deepEqual([maxWidth, maxHeight], ["calc(100% - 16px)", "calc(100% - 16px)"]);

    mounted.dispose();
    assert.equal(layer.element.childElementCount, 0);
  });

  test("anchors an interactive slot to every position", (t) => {
    const { layer } = createLayer(t);

    for (const [position, ...expected] of [
      ["top-left", "12px", "", "", "12px", ""],
      ["top-center", "12px", "", "", "50%", "translate(-50%, 0)"],
      ["top-right", "12px", "12px", "", "", ""],
      ["middle-left", "50%", "", "", "12px", "translate(0, -50%)"],
      ["center", "50%", "", "", "50%", "translate(-50%, -50%)"],
      ["middle-right", "50%", "12px", "", "", "translate(0, -50%)"],
      ["bottom-left", "", "", "12px", "12px", ""],
      ["bottom-center", "", "", "12px", "50%", "translate(-50%, 0)"],
      ["bottom-right", "", "12px", "12px", "", ""]
    ] as const) {
      const content = document.createElement("span");
      layer.mount(content, { position, inset: 12, interactive: true });
      const slot = content.parentElement;
      assert.ok(slot);

      const { top, right, bottom, left, transform, pointerEvents } = slot.style;
      assert.deepEqual([top, right, bottom, left, transform], expected, position);
      assert.equal(pointerEvents, "auto");
    }
  });
});
