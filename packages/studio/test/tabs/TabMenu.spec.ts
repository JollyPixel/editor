// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TabMenu } from "../../src/tabs/TabMenu.ts";

describe("TabMenu", () => {
  for (const [inWindow, label, icon] of [
    [false, "Open in new window", "pop-out"],
    [true, "Move back to the studio", "pop-in"]
  ] as const) {
    test(`offers "${label}" and toggles the tab's window`, () => {
      let toggles = 0;
      const tabMenu = new TabMenu(inWindow, () => {
        toggles += 1;
      });
      const [entry] = tabMenu.entries;
      assert.ok(entry !== "separator");

      assert.deepEqual([entry.label, entry.icon], [label, icon]);
      tabMenu.run(entry.id);
      tabMenu.run("unknown");
      assert.equal(toggles, 1);
    });
  }
});
