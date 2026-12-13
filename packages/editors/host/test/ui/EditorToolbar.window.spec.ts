// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ContextMenu } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  mountToolbar as mount,
  query
} from "../helpers/ui/toolbar.ts";

describe("EditorToolbar window action", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("has no menu without a shell", async() => {
    const element = await mount(null, null);

    assert.equal(query(element, "#more-actions"), null);
    assert.ok(element.hasAttribute("empty"));
  });

  test("a shell alone shows the menu, whose window action asks the shell to toggle", async() => {
    let toggles = 0;
    const element = await mount(null, null, {
      shell: {
        framed: true,
        toggleWindow: () => {
          toggles += 1;
        }
      }
    });
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const more = query(element, "#more-actions");
    assert.ok(more);
    more.click();
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "window" }
    }));
    await element.updateComplete;

    assert.ok(!element.hasAttribute("empty"));
    assert.deepEqual(
      menu.items.map((entry) => (entry === "separator" ? entry : entry.label)),
      ["Open in new window"]
    );
    assert.equal(toggles, 1);
  });

  test("resting on the menu button fills the hover menu, whose picked item runs without a click", async() => {
    let toggles = 0;
    const element = await mount(null, null, {
      shell: {
        framed: false,
        toggleWindow: () => {
          toggles += 1;
        }
      }
    });
    const menu = query<ContextMenu>(element, "#toolbar-menu");
    assert.ok(menu);

    const more = query(element, "#more-actions");
    assert.ok(more);
    more.dispatchEvent(new PointerEvent("pointerenter"));
    menu.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "window" }
    }));

    assert.ok(menu.hover);
    assert.deepEqual(
      menu.items.map((entry) => (entry === "separator" ? entry : entry.label)),
      ["Move back to the studio"]
    );
    assert.equal(toggles, 1);
  });
});
