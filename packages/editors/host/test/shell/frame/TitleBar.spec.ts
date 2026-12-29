// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DESKTOP_FRAME_KEY,
  type DesktopFrame
} from "#src/shell/frame/DesktopFrame.ts";
import "#src/shell/frame/TitleBar.ts";
import { stubProperty } from "../../helpers/stub.ts";
import {
  find,
  mountElement
} from "../../helpers/ui/elements.ts";

test("TitleBar shows the app's icon when the desktop app gives one", async(t) => {
  t.after(() => document.body.replaceChildren());
  const frame: DesktopFrame = {
    menu: () => Promise.resolve([]),
    run: () => Promise.resolve()
  };
  t.after(stubProperty(window, DESKTOP_FRAME_KEY, frame));

  const older = await mountElement("jolly-title-bar");
  assert.equal(older.shadowRoot?.querySelector("img"), null);

  frame.icon = "data:image/svg+xml,icon";
  const current = await mountElement("jolly-title-bar");
  assert.equal(find<HTMLImageElement>(current, "img").src, frame.icon);
});
