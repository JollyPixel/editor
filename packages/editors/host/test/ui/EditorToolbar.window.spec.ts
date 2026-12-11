// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  mountToolbar as mount,
  query
} from "../helpers/ui/toolbar.ts";

describe("EditorToolbar window button", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("is absent without a shell", async() => {
    const element = await mount(null, null);

    assert.equal(query(element, ".window"), null);
    assert.ok(element.hasAttribute("empty"));
  });

  for (const [framed, icon, label] of [
    [true, "pop-out", "Open in new window"],
    [false, "pop-in", "Move back to the studio"]
  ] as const) {
    const where = framed ? "in a frame" : "in its own window";
    test(`offers "${label}" ${where} and asks the shell to toggle`, async() => {
      let toggles = 0;
      const element = await mount(null, null, {
        shell: {
          framed,
          toggleWindow: () => {
            toggles += 1;
          }
        }
      });
      const button = query(element, ".window")!;

      assert.ok(!element.hasAttribute("empty"));
      assert.equal(button.getAttribute("icon"), icon);
      assert.equal(button.getAttribute("label"), label);
      assert.match(button.title, /\(Ctrl\+Shift\+O\)$|\(⌘⇧O\)$/);
      button.click();
      assert.equal(toggles, 1);
    });
  }
});
