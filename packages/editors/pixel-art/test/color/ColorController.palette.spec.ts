// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  COLOR_PALETTE_MAX_SIZE,
  ColorPalette
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { rgba8ToColorChange } from "../../src/color/pickerChange.ts";
import { PaletteSelection } from "../../src/color/PaletteSelection.ts";
import { FakeCanvas } from "../fixtures/canvas.ts";
import {
  color,
  ColorSession
} from "./fixtures/colorSession.ts";

// CONSTANTS
const kBlack = { r: 0, g: 0, b: 0, a: 255 };
const kWhite = { r: 255, g: 255, b: 255, a: 255 };
const kBlue = { r: 0, g: 0, b: 255, a: 255 };
const kColors = ColorPalette.create().toJSON();
const kThird = rgba8ToColorChange(kColors[3]);

function dockedOn(
  start: number,
  end = start
): ColorSession {
  const session = ColorSession.docked();
  session.controller.selectPaletteColor(start);
  if (end !== start) {
    session.controller.extendPaletteSelection(end);
  }

  return session;
}

describe("UI.ColorController palette", () => {
  test("a committed change writes the selected slot until it is deselected or locked", () => {
    const session = dockedOn(3);
    const { controller, document } = session;
    const saved = { r: 17, g: 34, b: 51, a: 128 };
    assert.deepEqual(session.colors, [kThird, kThird]);

    controller.changeActive(color("#112233", 128 / 255));
    assert.deepEqual(document.palette.colorAt(3), saved);

    controller.deselectPaletteColor();
    controller.changeActive(color("#445566"));
    assert.deepEqual(document.palette.colorAt(3), saved);

    controller.selectPaletteColor(3);
    controller.paletteLocked = true;
    controller.changeActive(color("#112233"));
    controller.paletteLocked = false;
    controller.changeActive(color("#445566"));
    assert.deepEqual(document.palette.colorAt(3), saved);
    assert.deepEqual(controller.foreground, color("#445566"));
  });

  test("a peer change reaches the brush only for the selected slot, after any preview", () => {
    const session = dockedOn(3);
    const { controller, document } = session;

    document.changePaletteColor(4, kWhite);
    assert.deepEqual(controller.foreground, kThird);
    document.changePaletteColor(3, kWhite);
    assert.deepEqual(controller.foreground, color("#ffffff"));

    controller.previewActive(color("#abcdef"));
    document.changePaletteColor(3, kBlue);
    assert.deepEqual(controller.foreground, color("#abcdef"));
    controller.cancelDraft();
    assert.deepEqual(session.colors, [color("#0000ff"), color("#0000ff")]);
  });

  test("a peer shrinking the palette keeps the selection inside it", () => {
    const { controller, document } = dockedOn(9);

    document.replacePalette(ColorPalette.from([kBlack, kWhite]));

    assert.deepEqual(controller.foreground, color("#ffffff"));
  });

  test("each document keeps its own selected slot", () => {
    const session = dockedOn(3);
    const { controller, canvas } = session;
    const other = new FakeCanvas();

    session.activate(other.asCanvas());
    controller.changeActive(color("#445566"));
    assert.deepEqual(other.document.palette.toJSON(), kColors);

    session.activate(canvas.asCanvas());
    assert.deepEqual(controller.foreground, kThird);
  });

  test("a press outside the canvas and the color controls deselects the slot", () => {
    const { controller, canvas, host, document: doc } = dockedOn(3);
    const dock = host.appendChild(document.createElement("color-dock"));
    const stranger = document.createElement("color-dock");
    document.body.append(host, canvas.element, stranger);

    for (const kept of [canvas.element, dock]) {
      kept.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    }
    controller.changeActive(color("#0000ff"));
    assert.deepEqual(doc.palette.colorAt(3), kBlue);

    stranger.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    controller.changeActive(color("#ffffff"));
    assert.deepEqual(doc.palette.colorAt(3), kBlue);

    host.disconnect();
    controller.selectPaletteColor(3);
    stranger.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    controller.changeActive(color("#ffffff"));
    assert.deepEqual(doc.palette.colorAt(3), kWhite);
    document.body.replaceChildren();
  });

  test("an eyedropper or strip color drops the selected slot and becomes recent, shift adds it", () => {
    const { controller, document } = dockedOn(3);

    controller.onColorPicked(color("#3355ff"));
    controller.selectPaletteColor(3);
    controller.pickStripColor({ ...color("#336699"), add: false });
    assert.deepEqual(controller.foreground, color("#336699"));
    assert.deepEqual(document.palette.toJSON(), kColors);
    assert.deepEqual(controller.recentColors, [color("#336699"), color("#3355ff")]);

    controller.pickStripColor({ ...color("#663399", 0.5), add: true });
    assert.deepEqual(document.palette.toJSON(), [...kColors, { r: 102, g: 51, b: 153, a: 128 }]);
  });

  test("stepping through slots wraps around and needs the docked picker", () => {
    const { controller } = new ColorSession();
    assert.equal(controller.stepPaletteColor(1), false);

    controller.docked = true;
    controller.stepPaletteColor(1);
    assert.deepEqual(controller.foreground, rgba8ToColorChange(kColors[0]));
    controller.deselectPaletteColor();
    assert.equal(controller.stepPaletteColor(-1), true);
    assert.deepEqual(controller.foreground, rgba8ToColorChange(kColors[9]));
    controller.stepPaletteColor(1);
    assert.deepEqual(controller.foreground, color("#000000"));
  });

  test("a selection refuses bounds that are not slots", () => {
    for (const bound of [-1, 0.5, NaN]) {
      assert.throws(() => PaletteSelection.at(bound), RangeError, String(bound));
      assert.throws(() => PaletteSelection.at(0).extendTo(bound), RangeError, String(bound));
    }
  });
});

describe("UI.ColorController palette edits", () => {
  test("the ramp fills the range in the chosen space as one edit", () => {
    const session = ColorSession.docked();
    const { controller, document } = session;
    document.changePaletteColor(2, kBlack);
    document.changePaletteColor(4, kWhite);
    controller.selectPaletteColor(2);
    controller.extendPaletteSelection(4);
    let changes = 0;
    document.on("palette-changed", () => changes++);

    controller.editPalette({ type: "ramp" });
    assert.deepEqual(document.palette.colorAt(3), { r: 99, g: 99, b: 99, a: 255 });
    session.space = "srgb";
    controller.editPalette({ type: "ramp" });
    assert.deepEqual(document.palette.colorAt(3), { r: 128, g: 128, b: 128, a: 255 });
    assert.equal(changes, 2);
    assert.deepEqual(controller.foreground, color("#ffffff"));
  });

  test("edits leave a locked palette alone, and a ramp needs three slots", () => {
    const { controller, document } = dockedOn(0, 1);

    controller.editPalette({ type: "ramp" });
    controller.paletteLocked = true;
    controller.extendPaletteSelection(5);
    for (const type of ["ramp", "reverse", "duplicate", "remove", "add"] as const) {
      controller.editPalette({ type });
      assert.deepEqual(document.palette.toJSON(), kColors, type);
    }
    assert.deepEqual(controller.foreground, rgba8ToColorChange(kColors[5]));
  });

  test("sort and reverse act on the range, or on the whole palette without one", () => {
    const { controller, document } = dockedOn(0, 2);

    controller.editPalette({ type: "reverse" });
    assert.deepEqual(
      document.palette.toJSON(),
      [kColors[2], kColors[1], kColors[0], ...kColors.slice(3)]
    );

    controller.selectPaletteColor(0);
    controller.editPalette({ type: "sort", key: "lightness" });
    assert.deepEqual(document.palette.colorAt(0), kBlack);
    assert.deepEqual(document.palette.colorAt(9), kWhite);
  });

  test("duplicate copies the range after itself and delete removes it, keeping one color", () => {
    const { controller, document } = dockedOn(3, 4);

    controller.editPalette({ type: "duplicate" });
    assert.deepEqual(
      document.palette.toJSON(),
      [...kColors.slice(0, 5), ...kColors.slice(3)]
    );
    assert.deepEqual(controller.foreground, rgba8ToColorChange(kColors[4]));

    controller.editPalette({ type: "remove" });
    assert.deepEqual(document.palette.toJSON(), kColors);

    controller.selectPaletteColor(0);
    controller.extendPaletteSelection(9);
    controller.editPalette({ type: "remove" });
    assert.deepEqual(document.palette.toJSON(), kColors);
  });

  test("add inserts the active color at the end, or after the selected slot", () => {
    const { controller, document } = ColorSession.docked();
    const added = { r: 18, g: 52, b: 86, a: 255 };
    controller.changeActive(color("#123456"));

    controller.editPalette({ type: "add" });
    assert.deepEqual(document.palette.toJSON(), [...kColors, added]);

    controller.selectPaletteColor(1);
    controller.editPalette({ type: "add" });
    assert.deepEqual(
      document.palette.toJSON(),
      [...kColors.slice(0, 2), kColors[1], ...kColors.slice(2), added]
    );
  });

  test("dropping a slot of the range moves the whole range, and copy duplicates it", () => {
    const { controller, document } = dockedOn(0, 1);

    controller.dropPaletteColors({ from: 1, to: 9, copy: false });
    const moved = [...kColors.slice(2), kColors[0], kColors[1]];
    assert.deepEqual(document.palette.toJSON(), moved);

    controller.dropPaletteColors({ from: 5, to: 0, copy: true });
    assert.deepEqual(document.palette.toJSON(), [kColors[7], ...moved]);
  });

  test("a palette from the texture keeps its first 256 colors, or the palette when it has none", () => {
    const { controller, document, messages } = new ColorSession();

    controller.editPalette({ type: "from-texture" });
    assert.deepEqual(document.palette.toJSON(), kColors);

    document.buffer.replacePixels(new Uint8ClampedArray([255, 255, 255, 255]), { x: 1, y: 1 });
    controller.editPalette({ type: "from-texture" });
    assert.deepEqual(document.palette.toJSON(), [kWhite]);

    const size = { x: COLOR_PALETTE_MAX_SIZE + 2, y: 1 };
    const pixels = Array.from(
      { length: size.x },
      (_, index) => [index % 256, index >> 8, 0, 255]
    );
    document.buffer.replacePixels(new Uint8ClampedArray(pixels.flat()), size);
    controller.editPalette({ type: "from-texture" });
    assert.equal(document.palette.size, COLOR_PALETTE_MAX_SIZE);
    assert.deepEqual(document.palette.colorAt(0), kBlack);
    assert.deepEqual(messages, [
      "The texture has no visible colors",
      "Kept the first 256 colors of the texture"
    ]);
  });
});
