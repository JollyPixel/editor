// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { reclaimCanvasFocus } from "../../src/session/reclaimCanvasFocus.ts";

describe("reclaimCanvasFocus", () => {
  test("takes focus from a clicked button when the pointer enters the canvas", () => {
    using page = startPage("<button>Play</button>");
    page.focus("button");

    page.enterCanvas();

    assert.equal(document.activeElement, page.canvas);
  });

  test("takes focus from button-like inputs and roles", () => {
    for (const markup of [
      "<input type=\"checkbox\">",
      "<input type=\"radio\">",
      "<div role=\"button\" tabindex=\"0\">Play</div>",
      "<button role=\"radio\">Move</button>",
      "<button role=\"tab\">Scene</button>"
    ]) {
      using page = startPage(markup);
      page.focus(":not(canvas)");

      page.enterCanvas();

      assert.equal(document.activeElement, page.canvas, markup);
    }
  });

  test("takes focus from a button inside a shadow root", () => {
    using page = startPage("");
    const host = document.createElement("div");
    page.root.append(host);
    const button = document.createElement("button");
    host.attachShadow({ mode: "open" }).append(button);
    button.focus();

    page.enterCanvas();

    assert.equal(document.activeElement, page.canvas);
  });

  test("keeps focus on fields, lists and trees", () => {
    for (const markup of [
      "<input type=\"text\">",
      "<input type=\"range\">",
      "<textarea></textarea>",
      "<div role=\"treeitem\" tabindex=\"0\">Actor</div>",
      "<button role=\"option\">Grass</button>"
    ]) {
      using page = startPage(markup);
      const field = page.focus(":not(canvas)");

      page.enterCanvas();

      assert.equal(document.activeElement, field, markup);
    }
  });

  test("keeps focus on a button whose popup is open or that sits in one", () => {
    for (const markup of [
      "<button aria-expanded=\"true\">Shapes</button>",
      "<div popover><button>Cube</button></div>",
      "<dialog open><button>Cancel</button></dialog>"
    ]) {
      using page = startPage(markup);
      const button = page.focus("button");

      page.enterCanvas();

      assert.equal(document.activeElement, button, markup);
    }
  });

  test("stops once the signal aborts", () => {
    using page = startPage("<button>Play</button>");
    const button = page.focus("button");

    page.controller.abort();
    page.enterCanvas();

    assert.equal(document.activeElement, button);
  });
});

function startPage(
  markup: string
) {
  const root = document.createElement("div");
  root.innerHTML = markup;
  const canvas = document.createElement("canvas");
  canvas.tabIndex = -1;
  document.body.append(root, canvas);
  const controller = new AbortController();
  reclaimCanvasFocus(canvas, controller.signal);

  return {
    root,
    canvas,
    controller,
    focus(selector: string): HTMLElement {
      const element = root.querySelector<HTMLElement>(selector);
      assert.ok(element);
      element.focus();
      assert.equal(document.activeElement, element);

      return element;
    },
    enterCanvas(): void {
      canvas.dispatchEvent(new window.Event("pointerenter"));
    },
    [Symbol.dispose](): void {
      controller.abort();
      root.remove();
      canvas.remove();
    }
  };
}
