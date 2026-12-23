// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PixelArtCanvas } from "#src/PixelArtCanvas.ts";
import { PixelDocument } from "#src/PixelDocument.ts";
import { PeerPresence } from "#src/rendering/presence/PeerPresence.ts";
import type {
  Mode,
  Vec2
} from "#src/types.ts";
import {
  canvasPixels,
  context2d,
  readPixel
} from "./fixtures/canvas.ts";
import { createCanvas } from "./helpers/canvas.ts";
import {
  BLACK,
  RED,
  rgba,
  TRANSPARENT,
  WHITE
} from "./helpers/colors.ts";
import {
  makeCanvas,
  makeContainer,
  stubRect
} from "./helpers/dom.ts";
import { wheel } from "./helpers/events.ts";
import { FakeFrames } from "./helpers/frames.ts";
import { LocalHistory } from "./helpers/history/LocalHistory.ts";
import {
  freeData,
  makeRect
} from "./helpers/uv/map.ts";
import { readBorders } from "./helpers/uv/overlay.ts";

function readAt(
  canvas: HTMLCanvasElement,
  x: number,
  y: number
): number[][] {
  return [1, 4].map((offset) => readPixel(canvasPixels(canvas), { x, y: y + offset }, canvas.width));
}

describe("PixelArtCanvas view", () => {
  test("starts at the zoom that fits the texture, unless one is given", () => {
    const cases: [string, number, number, ConstructorParameters<typeof PixelArtCanvas>[1], number][] = [
      ["fitted with a margin", 200, 8, {}, 22],
      ["smaller container", 100, 8, {}, 11],
      ["given", 200, 8, { zoom: { default: 4 } }, 4],
      ["capped to max", 200, 2, { zoom: { max: 5 } }, 5],
      ["raised to min", 200, 1000, {}, 1],
      ["unmeasured container", 0, 8, {}, 4]
    ];
    for (const [name, container, size, options, expected] of cases) {
      const manager = new PixelArtCanvas(makeContainer(container), {
        texture: { maxSize: 1024, size: { x: size } },
        ...options
      });
      assert.equal(manager.zoom.value, expected, name);
      assert.deepEqual([manager.textureSize, manager.maxTextureSize], [{ x: size, y: size }, 1024], name);
      manager.destroy();
    }
    assert.equal(createCanvas({ zoom: {}, texture: { size: { x: 8, y: 20 } } }).manager.zoom.value, 9);
  });

  test("takes its background from the container's CSS, the option or the setter", () => {
    const { manager, canvas } = createCanvas({
      backgroundTransparency: {
        colors: { odd: "transparent", even: "transparent" },
        squareSize: 8
      }
    });
    function shownOutside() {
      return readPixel(canvasPixels(canvas), { x: 199, y: 199 }, canvas.width);
    }
    assert.deepEqual([manager.backgroundColor, shownOutside()], ["rgba(18, 52, 86, 1)", [18, 52, 86, 255]]);
    manager.backgroundColor = "#00ff00";
    assert.deepEqual([manager.backgroundColor, shownOutside()], ["rgba(0, 255, 0, 1)", [0, 255, 0, 255]]);
    assert.equal(createCanvas({ backgroundColor: "#ff0000" }).manager.backgroundColor, "rgba(255, 0, 0, 1)");
  });

  test("follows the size of its container, overlays included, and of a new one", () => {
    const { manager, canvas, overlay, container, move } = createCanvas();
    manager.uv.create({ width: 4, height: 4 });
    manager.uv.showAll = true;
    function read() {
      return [canvas.width, overlay.getAttribute("width"), manager.camera.x, readBorders(overlay)[0].box[0]];
    }
    assert.deepEqual(read(), [200, "200", 36, 36]);
    stubRect(container, { width: 300, height: 300 });
    manager.onResize();
    assert.deepEqual(read(), [300, "300", 86, 86]);
    for (const size of [{ width: 0, height: 9 }, { width: 9, height: 0 }]) {
      stubRect(container, size);
      manager.onResize();
      assert.deepEqual(read(), [300, "300", 86, 86]);
    }

    const other = makeContainer(200);
    manager.reparentCanvasTo(other);
    assert.deepEqual(read(), [200, "200", 36, 36]);
    assert.deepEqual([container.childElementCount, [...other.children]], [0, [canvas, overlay]]);
    assert.equal(manager.parentHtmlElement, other);

    const positions: (Vec2 | null)[] = [];
    manager.onCursorMove = (position) => positions.push(position);
    assert.equal(typeof manager.onCursorMove, "function");
    move([4, 5], [-1, 5]);
    canvas.dispatchEvent(new MouseEvent("mouseleave"));
    assert.deepEqual(positions, [{ x: 4, y: 5 }, null, null]);
    manager.destroy();
    assert.equal(other.childElementCount, 0);
    move([4, 5]);
    assert.equal(positions.length, 3);
  });

  test("only move mode pans on a primary drag, and centerTexture comes back", () => {
    for (const [mode, moved] of [["move", 2], ["select", 0]] as const) {
      const { manager, press, release } = createCanvas({ defaultMode: mode });
      const { framing, camera } = manager;
      press([4, 4]);
      const { x, y } = manager.viewport.toScreen({ x: 6.5, y: 5.5 });
      window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, clientX: x, clientY: y }));
      window.dispatchEvent(new MouseEvent("mouseup"));
      release();
      assert.deepEqual(manager.camera, { x: 36 + (moved * 16), y: 36 + (moved * 8) }, mode);
      manager.centerTexture();
      assert.deepEqual(manager.camera, camera, mode);
      manager.framing = { ...framing, zoom: 8 };
      assert.deepEqual(manager.framing, { ...framing, zoom: 8 });
    }
  });

  test("a wheel zoom eases over frames until it settles or the canvas is destroyed", (t) => {
    let now = 0;
    t.mock.method(performance, "now", () => now);
    const frames = new FakeFrames(t);
    const { manager, canvas } = createCanvas({ defaultMode: "move", zoom: { default: 4 } });
    canvas.dispatchEvent(wheel({ deltaY: -100 }));
    canvas.dispatchEvent(wheel({ deltaY: -100 }));
    assert.deepEqual([manager.zoom.value, frames.length], [4, 1]);
    now += 16;
    frames.run();
    const { value, target } = manager.zoom;
    assert.ok(value > 4 && value < target);
    now += 1000;
    frames.run();
    assert.deepEqual([manager.zoom.value, frames.length], [target, 0]);
    canvas.dispatchEvent(wheel({ deltaY: 100 }));
    assert.equal(frames.length, 1);
    manager.destroy();
    assert.equal(frames.length, 0);
  });

  test("draws the grid once shown, dashed in its color, unless its cells are too small", () => {
    for (const [zoom, drawn] of [[16, true], [1, false]] as const) {
      const { manager, canvas } = createCanvas({
        zoom: { default: zoom },
        grid: { size: 2, color: "#ff0000" }
      });
      const { x, y } = manager.viewport.toScreen({ x: 4, y: 0 });
      const white = [rgba(WHITE), rgba(WHITE)];
      assert.deepEqual(readAt(canvas, x, y), white);
      manager.grid.visible = true;
      assert.deepEqual(readAt(canvas, x, y), drawn ? [rgba(BLACK), rgba(RED)] : white);
    }
  });

  test("a committed stroke repaints once", (t) => {
    const { manager, canvas } = createCanvas();
    const drawImage = t.mock.method(context2d(canvas), "drawImage");
    manager.centerTexture();
    const perFrame = drawImage.mock.callCount();
    assert.ok(perFrame > 0);
    manager.commitPixels([{ x: 1, y: 1 }, { x: 2, y: 2 }]);
    assert.equal(drawImage.mock.callCount(), 2 * perFrame);
  });

  test("renders peers in its own overlay", () => {
    const { manager, overlay } = createCanvas();
    assert.ok(manager.peerPresence instanceof PeerPresence);
    manager.peerPresence.cursors.set("peer", { pos: { x: 0, y: 0 }, color: "#f00", label: "Alice" });
    assert.match(overlay.textContent ?? "", /Alice/);
  });
});

describe("PixelArtCanvas texture", () => {
  test("can be resized, replaced, read as a canvas and checked for transparency", () => {
    const { manager, commands, paint } = createCanvas({ texture: { init: makeCanvas(8) } });
    assert.equal(manager.hasTransparency(makeRect(0, 0, 1)), true);
    assert.throws(() => {
      manager.textureSize = { x: 0, y: 4 };
    }, RangeError);
    manager.textureSize = { x: 16, y: 4 };
    assert.deepEqual(manager.textureSize, { x: 16, y: 4 });
    manager.undo();
    assert.deepEqual(manager.textureSize, { x: 8, y: 8 });
    manager.texture = makeCanvas(4);
    assert.deepEqual([manager.textureSize, manager.texture.length], [{ x: 4, y: 4 }, 64]);
    assert.deepEqual(
      commands.map(({ action }) => action),
      ["resized", "texture-replaced", "texture-replaced"]
    );
    paint(RED, [2, 1]);
    assert.deepEqual(readPixel(canvasPixels(manager.textureCanvas()), { x: 2, y: 1 }, 4), rgba(RED));
    assert.equal(manager.hasTransparency(makeRect(2, 1, 1)), false);
    assert.equal(manager.hasTransparency(makeRect(2, 1, 2)), true);
  });

  test("clearTexture keeps the UV slots unless told otherwise, in one undoable command", () => {
    for (const [includeUV, kept] of [[undefined, "1,1 2,1 5,1 6,1 1,2 2,2 5,2 6,2"], [true, ""]] as const) {
      const { manager, commands, cells } = createCanvas();
      manager.uv.restore({
        ...freeData("net", { front: makeRect(1, 1, 2), back: makeRect(5, 1, 2) }),
        state: "unfolded"
      });
      commands.length = 0;
      manager.clearTexture({ includeUV });
      assert.equal(cells(WHITE), kept);
      assert.equal(cells(TRANSPARENT).split(" ").length, kept === "" ? 64 : 56);
      assert.deepEqual(commands.map(({ action }) => action), ["texture-replaced"]);
      manager.undo();
      assert.equal(cells(TRANSPARENT), "");
      assert.ok(manager.uv.get("net"));
    }
  });
});

test("a mode refuses the shortcuts it has no use for", () => {
  const { manager, canvas, press, release } = createCanvas();
  const { shortcuts } = manager;
  const modes: Mode[] = ["paint", "erase", "fill", "move"];
  for (const mode of modes) {
    manager.mode = mode;
    press([1, 1], 2);
    release();
    shortcuts.snapBypassHeld = true;
    shortcuts.snapBypassHeld = false;
    assert.deepEqual([
      shortcuts.selectAll(),
      shortcuts.delete(),
      shortcuts.rotate("cw"),
      shortcuts.flipHorizontal(),
      shortcuts.flipVertical(),
      shortcuts.snapBypassHeld,
      shortcuts.panHeld
    ], Array.from({ length: 7 }, () => false), mode);
  }
  assert.equal(canvas.style.cursor, "grab");
});

describe("PixelArtCanvas history", () => {
  test("is off without a history", () => {
    const { manager, paint, drag, cells } = createCanvas({ history: undefined, defaultMode: "select" });
    paint(RED, [1, 1]);
    drag([1, 1], [2, 1]);
    drag([1, 1], [4, 4]);
    assert.equal(cells(RED), "4,4");
    assert.deepEqual([manager.canUndo(), manager.canRedo()], [false, false]);
    assert.deepEqual([manager.undoDepth(), manager.redoDepth()], [0, 0]);
    assert.deepEqual([manager.undo(), manager.redo()], [false, false]);
    manager.destroy();
  });

  test("is shared by the canvases of a document, and outlives them", () => {
    const document = new PixelDocument({ size: { x: 4, y: 4 } });
    const history = new LocalHistory();
    let drawEnds = 0;
    const states: number[] = [];
    const first = createCanvas({
      document,
      history,
      onDrawEnd: () => drawEnds++,
      onHistoryChange: ({ undoCount }) => states.push(undoCount)
    });
    const second = createCanvas({ document, history });
    assert.equal(first.manager.document, document);
    assert.equal(first.manager.uv, document.uv);
    first.paint(RED, [3, 3]);
    assert.deepEqual([drawEnds, states], [1, [1]]);
    assert.equal(second.manager.undo(), true);
    assert.equal(first.cells(RED), "");
    assert.deepEqual([first.manager.undoDepth(), first.manager.redoDepth()], [0, 1]);
    first.manager.destroy();
    assert.equal(first.manager.redo(), false);
    drawEnds = 0;

    const third = createCanvas({ document, history });
    assert.equal(third.manager.redo(), true);
    assert.equal(third.cells(RED), "3,3");
    assert.deepEqual([third.manager.canUndo(), third.manager.canRedo()], [true, false]);
    assert.equal(drawEnds, 0);
    document.applyRemoteCommand({ action: "resized", metadata: { size: { x: 6, y: 6 } } });
    assert.deepEqual(third.manager.textureSize, { x: 6, y: 6 });
  });
});
