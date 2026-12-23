// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import type { ClipboardOperationResult } from "#src/clipboard/types.ts";
import type { PixelArtCanvasOptions } from "#src/PixelArtCanvas.ts";
import { SelectEngine } from "#src/tools/SelectEngine.ts";
import type { RGBA8 } from "#src/types.ts";
import { context2d } from "./fixtures/canvas.ts";
import type { Texel } from "./helpers/canvas.ts";
import {
  BLACK,
  BLUE,
  RED,
  rgba,
  TRANSPARENT,
  WHITE
} from "./helpers/colors.ts";
import { createSelectCanvas } from "./helpers/selection.ts";

// CONSTANTS
const kFloating = { hasSelection: true, isFloating: true };
const kSelected = { hasSelection: true, isFloating: false };

function createPasteCanvas(
  options: PixelArtCanvasOptions = {}
) {
  const results: string[] = [];
  const png = new Blob(["png"], { type: "image/png" });
  const item: ClipboardItem = {
    types: [png.type],
    presentationStyle: "unspecified",
    getType: async() => png
  };
  const created = createSelectCanvas({
    clipboard: {
      read: async() => [item],
      write: async() => undefined
    },
    onClipboardResult: ({ code }) => results.push(code),
    ...options
  });

  return {
    ...created,
    results,
    async paste(
      colors: RGBA8[],
      at?: Texel
    ): Promise<ClipboardOperationResult> {
      const source = document.createElement("canvas");
      source.width = colors.length;
      source.height = 1;
      const image = context2d(source).createImageData(colors.length, 1);
      image.data.set(colors.flatMap(rgba));
      context2d(source).putImageData(image, 0, 0);
      if (at !== undefined) {
        created.move(at);
      }
      const { createImageBitmap } = globalThis;
      Object.assign(globalThis, {
        createImageBitmap: async() => Object.assign(source, { close: () => undefined })
      });
      try {
        return await created.manager.pasteClipboard();
      }
      finally {
        Object.assign(globalThis, { createImageBitmap });
      }
    }
  };
}

describe("PixelArtCanvas image paste", () => {
  test("floats at the cursor in select mode, then places its visible pixels as they are", async() => {
    const modes: string[] = [];
    const { manager, commands, paste, drag, cells, events, results } = createPasteCanvas({
      defaultMode: "paint",
      onModeChange: (mode) => modes.push(mode)
    });
    const translucent = { r: 40, g: 50, b: 60, a: 128 };
    const result = await paste([TRANSPARENT, translucent], [3, 4]);
    assert.equal(result.code, "pasted");
    assert.deepEqual([results, modes, manager.mode], [["pasted"], ["select"], "select"]);
    assert.deepEqual([commands, manager.tools.select.isFloating], [[], true]);
    drag([3, 4]);
    assert.equal(cells(translucent), "3,4");
    assert.equal(cells(WHITE).split(" ").length, 63);
    assert.deepEqual(events, [kFloating, "committed", kSelected]);
  });

  test("lands on the view centre without a cursor, and keeps what overflows", async() => {
    const { manager, paste, drag, cells, outline } = createPasteCanvas();
    await paste([RED], [2, 2]);
    manager.shortcuts.delete();
    await paste([RED], [-1, 2]);
    assert.deepEqual(outline(), [4, 4, 1, 1]);
    manager.shortcuts.delete();
    await paste([...Array.from({ length: 9 }, () => RED), BLUE], [6, 0]);
    assert.deepEqual(outline(), [0, 0, 10, 1]);
    drag([0, 0], [-2, 0]);
    assert.deepEqual([cells(RED), cells(BLUE)], ["0,0 1,0 2,0 3,0 4,0 5,0 6,0", "7,0"]);
  });

  test("is deposited where it floats by whatever ends it, but not by a delete", async() => {
    type Created = ReturnType<typeof createPasteCanvas>;
    const cases: [string, (created: Created) => unknown, string][] = [
      ["a click outside", ({ drag }) => drag([6, 6]), "2,2"],
      ["another mode", ({ manager }) => {
        manager.mode = "paint";
      }, "2,2"],
      ["select all, which includes it", ({ manager, drag }) => {
        manager.shortcuts.selectAll();
        drag([2, 2], [3, 2]);
      }, "3,2"],
      ["another paste", ({ paste }) => paste([BLUE], [4, 4]), "2,2"],
      ["delete", ({ manager }) => assert.equal(manager.tools.select.delete(), true), ""]
    ];
    for (const [name, end, expected] of cases) {
      const created = createPasteCanvas();
      const { manager, paste, cells, commands } = created;
      await paste([RED], [2, 2]);
      await end(created);
      assert.equal(cells(RED), expected, name);
      assert.equal(commands.length === 0, expected === "", name);
      assert.equal(manager.tools.select.isFloating, name === "another paste", name);
    }
  });

  test("turns while floating without an edit, and has no resize handles", async() => {
    const { manager, commands, paste, drag, cells, handles, shown } = createPasteCanvas();
    await paste([RED, BLUE], [3, 3]);
    assert.equal(manager.shortcuts.flipHorizontal(), true);
    assert.deepEqual([shown([2, 3]), shown([3, 3])], [rgba(BLUE), rgba(RED)]);
    assert.deepEqual([commands, handles()], [[], []]);
    drag([3, 3]);
    assert.deepEqual([cells(BLUE), cells(RED), handles().length], ["2,3", "3,3", 4]);
  });

  test("undoes to no selection, a later move of it to the paste", async() => {
    const { manager, paste, drag, cells, outline } = createPasteCanvas();
    await paste([RED], [2, 2]);
    drag([2, 2], [4, 4]);
    drag([4, 4], [6, 6]);
    assert.equal(cells(RED), "6,6");
    manager.undo();
    assert.deepEqual([cells(RED), outline()], ["4,4", [4, 4, 1, 1]]);
    manager.undo();
    assert.deepEqual([cells(RED), outline()], ["", null]);
    manager.redo();
    assert.deepEqual([cells(RED), outline()], ["4,4", [4, 4, 1, 1]]);
  });

  test("an undo while it floats drops it for the restored selection", async() => {
    const { manager, paint, paste, drag, cells, outline } = createPasteCanvas();
    paint(BLACK, [1, 1]);
    drag([1, 1], [2, 1]);
    drag([1, 1], [1, 3]);
    await paste([RED], [6, 6]);
    manager.undo();
    assert.equal(manager.tools.select.isFloating, false);
    assert.deepEqual(outline(), [1, 1, 2, 1]);
    manager.mode = "paint";
    assert.deepEqual([cells(BLACK), cells(RED)], ["1,1", ""]);
  });

  test("a refused image leaves the mode and the pixels alone", async(t) => {
    const { manager, commands, paste, results } = createPasteCanvas({ defaultMode: "paint" });
    assert.equal((await paste(Array.from({ length: 33 }, () => RED))).maxSize, 32);
    const importSelection = t.mock.method(SelectEngine.prototype, "importSelection", () => false);
    await paste([RED]);
    importSelection.mock.mockImplementation(() => {
      throw new Error("boom");
    });
    await paste([RED]);
    assert.deepEqual(results, ["image-too-large", "paste-failed", "paste-failed"]);
    assert.equal(manager.mode, "paint");
    assert.deepEqual([commands, manager.tools.select.hasSelection], [[], false]);
  });
});

describe("PixelArtCanvas copy", () => {
  test("a pasted copy first leaves the original, then moves as real pixels", async() => {
    const { manager, paint, drag, press, move, release, cells, shown } = createSelectCanvas();
    paint(BLACK, [2, 2]);
    drag([2, 2], [3, 2]);
    await manager.copySelection();
    await manager.pasteClipboard();
    press([2, 2]);
    move([4, 4]);
    assert.deepEqual(shown([2, 2]), rgba(BLACK));
    release();
    assert.equal(cells(BLACK), "2,2 4,4");
    drag([4, 4], [6, 6]);
    assert.equal(cells(BLACK), "2,2 6,6");
  });

  test("the shortcuts report their result, copying only a selection", async() => {
    const results: ClipboardOperationResult[] = [];
    const { manager, drag } = createSelectCanvas({
      defaultMode: "paint",
      onClipboardResult: (result) => results.push(result)
    });
    assert.equal(manager.shortcuts.copy(), false);
    assert.equal(manager.shortcuts.paste(), true);
    await setImmediate();
    assert.equal(manager.mode, "paint");
    await manager.copySelection();
    manager.mode = "select";
    drag([2, 2], [3, 2]);
    assert.equal(manager.shortcuts.copy(), true);
    await setImmediate();
    assert.deepEqual(results, [
      { operation: "paste", code: "no-image" },
      { operation: "copy", code: "no-selection" },
      { operation: "copy", code: "copied-internal-only", source: "internal" }
    ]);
  });

  test("uses the clipboard of the browser by default, when it has one", async() => {
    const { navigator } = globalThis;
    let reads = 0;
    async function read() {
      reads++;

      return [];
    }
    try {
      for (const [clipboard, expected] of [[{ read, write: read }, 1], [{ read }, 0]] as const) {
        Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard } });
        reads = 0;
        await createSelectCanvas({ clipboard: undefined }).manager.pasteClipboard();
        assert.equal(reads, expected);
      }
    }
    finally {
      Object.defineProperty(globalThis, "navigator", { configurable: true, value: navigator });
    }
  });

  test("only one operation runs at a time", async() => {
    const deferred = Promise.withResolvers<ClipboardItem[]>();
    const { manager } = createSelectCanvas({
      clipboard: {
        read: () => deferred.promise,
        write: async() => undefined
      }
    });
    const first = manager.pasteClipboard();
    assert.equal((await manager.pasteClipboard()).code, "busy");
    assert.equal((await manager.copySelection()).code, "busy");
    deferred.resolve([]);
    assert.equal((await first).code, "no-image");
    assert.equal((await manager.copySelection()).code, "no-selection");
  });
});
