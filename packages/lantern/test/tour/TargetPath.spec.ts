// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TargetPath } from "#src/index.ts";

test("TargetPath runs each selector inside the previous match, or its shadow root", (t) => {
  document.body.innerHTML = `
    <jolly-editor-toolbar></jolly-editor-toolbar>
    <span>Outside</span>
    <jolly-pane key="blocks"><div class="list"><span>Stone</span></div></jolly-pane>
  `;
  t.after(() => document.body.replaceChildren());
  const shadow = document.querySelector("jolly-editor-toolbar")?.attachShadow({ mode: "open" });
  assert.ok(shadow);
  shadow.innerHTML = "<div class=\"group\"><button data-tour=\"save\">Save</button></div>";

  for (const [selectors, expected] of [
    [["jolly-editor-toolbar", "[data-tour=save]"], "Save"],
    [["jolly-pane[key=blocks]", "span"], "Stone"],
    [["[data-tour=save]"], undefined],
    [["jolly-editor-toolbar", "[data-tour=missing]"], undefined],
    [["jolly-missing", "span"], undefined]
  ] as const) {
    assert.equal(new TargetPath(selectors).resolve()?.textContent, expected, selectors.join(" > "));
  }
});
