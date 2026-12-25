// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DESKTOP_FRAME_KEY } from "#src/shell/frame/DesktopFrame.ts";
import "#src/shell/frame/FrameMenu.ts";
import { stubProperty } from "../../helpers/stub.ts";
import {
  find,
  fire,
  mountElement
} from "../../helpers/ui/elements.ts";

test("FrameMenu lists the desktop menu each time it opens, and shows only in the desktop app", async(t) => {
  t.after(() => document.body.replaceChildren());
  const browser = await mountElement("jolly-frame-menu");
  assert.equal(browser.hidden, true);
  assert.equal(browser.shadowRoot?.childElementCount, 0);

  t.after(stubProperty(HTMLElement.prototype, "showPopover", () => undefined));
  const items = [
    {
      id: "quit",
      label: "Quit"
    }
  ];
  const ran: string[] = [];
  t.after(stubProperty(window, DESKTOP_FRAME_KEY, {
    menu: () => Promise.resolve([...items]),
    run: async(id: string) => void ran.push(id)
  }));
  const element = await mountElement("jolly-frame-menu");
  const menu = find<HTMLElementTagNameMap["jolly-context-menu"]>(element, "jolly-context-menu");
  const openBelow = t.mock.method(menu, "openBelow", () => undefined);
  const button = find(element, "jolly-button");
  assert.equal(element.hidden, false);

  button.click();
  await t.waitFor(() => assert.equal(openBelow.mock.callCount(), 1));
  assert.deepEqual(menu.items, items);
  assert.equal(openBelow.mock.calls[0].arguments[0], button);

  fire(menu, "jolly-context-action", { id: "quit" });
  assert.deepEqual(ran, ["quit"]);
});
