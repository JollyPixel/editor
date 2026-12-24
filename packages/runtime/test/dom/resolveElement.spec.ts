// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { resolveElement } from "../../src/dom/resolveElement.ts";
import { resolveRuntimeCanvas } from "../../src/startup/resolveRuntimeCanvas.ts";
import { mount } from "../helpers/createRuntime.ts";

describe("resolveElement", () => {
  test("returns an element as is and queries a selector", (t) => {
    const container = mount(t, document.createElement("div"));
    container.id = "game-container";
    const canvas = document.createElement("canvas");
    assert.equal(resolveRuntimeCanvas(canvas), canvas);

    container.append(canvas);
    assert.equal(resolveRuntimeCanvas("#game-container > canvas"), canvas);

    const other = document.implementation.createHTMLDocument();
    assert.equal(resolveElement("body", HTMLElement, other), other.body);
  });

  test("throws on a missing element or another element type", (t) => {
    const container = mount(t, document.createElement("div"));
    container.id = "game-container";

    for (const [target, name, message] of [
      ["#missing > canvas", "Error", 'No element matching the selector "#missing > canvas" was found.'],
      [
        "#game-container",
        "TypeError",
        'The element matching the selector "#game-container" is not an HTMLCanvasElement.'
      ],
      [
        container as HTMLElement as HTMLCanvasElement,
        "TypeError",
        "Expected an HTMLCanvasElement or a CSS selector."
      ]
    ] as const) {
      assert.throws(() => resolveRuntimeCanvas(target), { name, message });
    }
  });
});
