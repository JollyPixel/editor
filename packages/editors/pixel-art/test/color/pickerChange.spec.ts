// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  parseColorChange,
  rgba8ToColorChange,
  colorWithOpacity,
  pickerSource,
  colorChangeToRgba8
} from "../../src/color/pickerChange.ts";

function listenedSwatch() {
  const events: unknown[] = [];
  const element = Object.assign(document.createElement("div"), {
    color: "#123456",
    opacity: 0.5
  });
  for (const type of ["color-change", "color-preview"]) {
    element.addEventListener(type, (event) => {
      if (event instanceof CustomEvent) {
        events.push([type, event.detail, event.bubbles && event.composed]);
      }
    });
  }

  return {
    element,
    events
  };
}

describe("pickerChange", () => {
  test("colorWithOpacity replaces alpha and falls back to black", () => {
    assert.deepEqual(
      { ...colorWithOpacity("#336699", 0.5) },
      { r: 0.2, g: 0.4, b: 0.6, a: 0.5 }
    );
    assert.deepEqual(
      { ...colorWithOpacity("not-a-color", 0.25) },
      { r: 0, g: 0, b: 0, a: 0.25 }
    );
  });

  test("an eight-digit hex, a byte color and a picker detail convert to each other", () => {
    const detail = { hex: "#123456", opacity: 128 / 255 };
    const bytes = { r: 18, g: 52, b: 86, a: 128 };

    assert.deepEqual(parseColorChange("#12345680"), detail);
    assert.equal(parseColorChange("#zzz"), null);
    assert.deepEqual(rgba8ToColorChange(bytes), detail);
    assert.deepEqual(colorChangeToRgba8(detail), bytes);
  });

  test("a picker source reads the element, previews an input and commits the last write", () => {
    const { element, events } = listenedSwatch();
    const source = pickerSource(element);
    assert.equal(source.read(), "#12345680");

    source.write("nope", true);
    assert.equal(source.read(), "#12345680");

    source.write("#ff000080", false);
    assert.equal(source.read(), "#ff000080");
    source.write("#00ff00ff", true);
    assert.deepEqual([element.color, element.opacity], ["#00ff00", 1]);
    assert.deepEqual(events, [
      ["color-preview", { hex: "#ff0000", opacity: 128 / 255 }, true],
      ["color-change", { hex: "#00ff00", opacity: 1 }, true]
    ]);
  });
});
