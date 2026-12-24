// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  createRuntime,
  mount
} from "../helpers/createRuntime.ts";

describe("reclaimCanvasFocus", () => {
  for (const [title, reclaimed, markups] of [
    ["takes focus from buttons when the pointer enters the canvas", true, [
      "<button>Play</button>",
      "<input type=\"checkbox\">",
      "<input type=\"radio\">",
      "<div role=\"button\" tabindex=\"0\">Play</div>",
      "<button role=\"radio\">Move</button>",
      "<button role=\"tab\">Scene</button>"
    ]],
    ["keeps focus on fields, lists and trees", false, [
      "<input type=\"text\">",
      "<input>",
      "<input type=\"range\">",
      "<textarea></textarea>",
      "<div role=\"treeitem\" tabindex=\"0\">Actor</div>",
      "<button role=\"option\">Grass</button>"
    ]],
    ["keeps focus on a button whose popup is open or that sits in one", false, [
      "<button aria-expanded=\"true\">Shapes</button>",
      "<div popover><button>Cube</button></div>",
      "<dialog open><button>Cancel</button></dialog>"
    ]]
  ] as const) {
    test(title, (t) => {
      const { canvas, runtime } = createRuntime(t, { focusCanvas: "viewport" });
      const page = mount(t, document.createElement("div"));
      runtime.start();
      canvas.dispatchEvent(new window.Event("pointerenter"));
      assert.equal(document.activeElement, canvas);

      for (const markup of markups) {
        page.innerHTML = markup;
        const focused = page.querySelector<HTMLElement>("button, input, textarea, [tabindex]");
        assert.ok(focused);
        focused.focus();
        assert.equal(document.activeElement, focused, markup);

        canvas.dispatchEvent(new window.Event("pointerenter"));
        assert.equal(document.activeElement, reclaimed ? canvas : focused, markup);
      }
    });
  }

  test("looks for buttons and open popups through shadow roots", (t) => {
    const { canvas, runtime } = createRuntime(t, { focusCanvas: "viewport" });
    runtime.start();

    for (const tagName of ["div", "dialog"]) {
      const host = document.createElement("div");
      mount(t, document.createElement(tagName)).append(host);
      const button = document.createElement("button");
      host.attachShadow({ mode: "open" }).append(button);
      button.focus();

      canvas.dispatchEvent(new window.Event("pointerenter"));
      assert.equal(document.activeElement === canvas, tagName === "div", tagName);
    }
  });
});
