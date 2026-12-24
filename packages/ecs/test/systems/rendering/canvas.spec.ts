// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CanvasDimensions,
  CanvasSize,
  createCanvasFit,
  Viewport
} from "../../../src/systems/rendering/index.ts";

describe("Systems.Rendering.CanvasSize", () => {
  test("commits each new size once, and none while the canvas is hidden", () => {
    const size = new CanvasSize();
    const sizes = [[800, 600], [0, 0], [800, 600], [800, 600], [0, 0], [1024, 768]];
    const committed = sizes.map(([width, height]) => {
      size.fit(width, height);

      return size.commit();
    });
    const first = new CanvasDimensions(800, 600);
    const last = new CanvasDimensions(1024, 768);
    assert.deepEqual(committed, [first, null, null, null, null, last]);
    assert.equal(size.dimensions, committed.at(-1));
  });

  test("letterboxes the available area to a ratio, or fills it without one", () => {
    const size = new CanvasSize();
    size.layout = createCanvasFit(16 / 9);
    size.fit(1000, 1000);
    assert.deepEqual(size.commit(), new CanvasDimensions(1000, 563));
    size.fit(2000, 900);
    assert.deepEqual(size.commit(), new CanvasDimensions(1600, 900));
    size.layout = createCanvasFit(null);
    size.fit(2000, 900);
    assert.deepEqual(size.commit(), new CanvasDimensions(2000, 900));
  });

  test("refuses a ratio that cannot letterbox", () => {
    for (const ratio of [-1, Number.POSITIVE_INFINITY]) {
      assert.throws(() => createCanvasFit(ratio), RangeError);
    }
  });

  test("observes the parent it fills, or the body it is letterboxed in", (t) => {
    const parent = {} as HTMLElement;
    const canvas = { parentElement: parent } as HTMLCanvasElement;
    const orphan = { parentElement: null } as HTMLCanvasElement;
    const body = {};
    Reflect.set(globalThis, "document", { body });
    t.after(() => Reflect.deleteProperty(globalThis, "document"));
    assert.equal(createCanvasFit(null).observeTarget(canvas), parent);
    assert.equal(createCanvasFit(null).observeTarget(orphan), orphan);
    assert.equal(createCanvasFit(1).observeTarget(canvas), body);
  });
});

describe("Systems.Rendering.Viewport", () => {
  test("clamps a rect outside the canvas to normalized bounds", () => {
    const { x, y, width, height } = new Viewport({ x: -0.5, y: 0.25, width: 2, height: NaN });
    assert.deepEqual([x, y, width, height], [0, 0.25, 1, 0]);
  });

  test("measures its aspect and rect in canvas pixels", () => {
    const canvas = new CanvasDimensions(801, 600);
    const right = new Viewport({ x: 0.5, y: 0, width: 0.5, height: 1 });
    assert.equal(right.aspect(canvas), 400.5 / 600);
    assert.equal(Viewport.full.aspect(canvas), canvas.aspect);
    assert.deepEqual(right.pixels(canvas), { x: 401, y: 0, width: 401, height: 600 });
  });
});
