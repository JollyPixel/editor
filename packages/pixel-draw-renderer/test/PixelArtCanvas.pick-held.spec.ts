// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelCommand } from "#src/sync/PixelCommand.ts";
import type { Mode } from "#src/types.ts";
import { createPixelArtCanvas } from "./helpers/canvas.ts";
import {
  moveTo,
  stroke
} from "./helpers/events.ts";

function makeManager(
  defaultMode: Mode
) {
  const commands: PixelCommand[] = [];
  const created = createPixelArtCanvas({
    texture: { defaultColor: "#123456" },
    zoom: { default: 4 },
    defaultMode,
    brush: {
      color: "#000000",
      secondaryColor: "#ffffff",
      size: 5,
      maxSize: 32
    },
    onCommand: (command) => commands.push(command)
  });

  return {
    ...created,
    commands
  };
}

describe("PixelArtCanvas — shortcuts.pickHeld", () => {
  for (const mode of ["paint", "fill"] as const) {
    test(`${mode} mode picks on every click while held, then resumes`, () => {
      const { manager, canvas, commands } = makeManager(mode);

      manager.shortcuts.pickHeld = true;
      stroke(canvas, [[100, 100]]);
      stroke(canvas, [[100, 100]], 2);

      assert.strictEqual(manager.brush.primary.asString("hex"), "#123456");
      assert.strictEqual(manager.brush.secondary.asString("hex"), "#123456");
      assert.strictEqual(manager.mode, mode);
      assert.strictEqual(commands.length, 0);

      manager.shortcuts.pickHeld = false;
      manager.brush.primary.set("#ff0000");
      stroke(canvas, [[100, 100]]);

      assert.strictEqual(manager.brush.primary.asString("hex"), "#ff0000");
      assert.strictEqual(commands.length, 1);
      manager.destroy();
    });
  }

  test("erase mode keeps erasing", () => {
    const { manager, canvas, commands } = makeManager("erase");

    manager.shortcuts.pickHeld = true;
    stroke(canvas, [[100, 100]]);

    assert.strictEqual(manager.brush.primary.asString("hex"), "#000000");
    assert.strictEqual(commands.length, 1);
    manager.destroy();
  });

  test("a mode entered while held picks", () => {
    const { manager, canvas, commands } = makeManager("erase");

    manager.shortcuts.pickHeld = true;
    manager.mode = "fill";
    stroke(canvas, [[100, 100]]);

    assert.strictEqual(manager.brush.primary.asString("hex"), "#123456");
    assert.strictEqual(commands.length, 0);
    manager.destroy();
  });

  test("the highlight shows at the pointer as soon as paint mode is entered", () => {
    const { manager, canvas, overlay } = makeManager("paint");
    const group = overlay.querySelector('g[data-overlay="brush-highlight"]');
    moveTo(canvas, 100, 100);
    manager.mode = "move";
    moveTo(canvas, 160, 140);

    manager.mode = "paint";
    const entered = group?.getAttribute("transform");
    assert.strictEqual(group?.getAttribute("visibility"), "visible");

    moveTo(canvas, 160, 140);
    assert.strictEqual(group?.getAttribute("transform"), entered);
    manager.destroy();
  });

  test("a window blur resumes painting", () => {
    const { manager, canvas, commands } = makeManager("paint");

    manager.shortcuts.pickHeld = true;
    window.dispatchEvent(new Event("blur"));
    stroke(canvas, [[100, 100]]);

    assert.strictEqual(manager.shortcuts.pickHeld, false);
    assert.strictEqual(commands.length, 1);
    manager.destroy();
  });

  test("the highlight shrinks to one pixel without a mouse move", () => {
    const { manager, canvas, overlay } = makeManager("paint");
    const group = overlay.querySelector('g[data-overlay="brush-highlight"]');
    moveTo(canvas, 100, 100);

    manager.shortcuts.pickHeld = true;
    assert.match(group?.getAttribute("transform") ?? "", /scale\(4\)/);

    manager.shortcuts.pickHeld = false;
    assert.match(group?.getAttribute("transform") ?? "", /scale\(20\)/);
    manager.destroy();
  });
});
