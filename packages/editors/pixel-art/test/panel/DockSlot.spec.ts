// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DockSlot } from "#src/panel/DockSlot.ts";
import { createHost } from "../fixtures/host.ts";

describe("DockSlot", () => {
  test("opens one dock at a time and notifies only on a change", () => {
    const host = createHost();
    let changes = 0;
    const slot = new DockSlot(host, () => changes++);
    const steps: [string, () => void, boolean[], number][] = [
      ["initial", () => undefined, [false, false], 0],
      ["show", () => slot.show("color"), [true, false], 1],
      ["show again", () => slot.show("color"), [true, false], 1],
      ["show the other", () => slot.show("normal-map"), [false, true], 2],
      ["hide a closed one", () => slot.hide("color"), [false, true], 2],
      ["hide", () => slot.hide("normal-map"), [false, false], 3],
      ["toggle on", () => slot.toggle("color"), [true, false], 4],
      ["toggle off", () => slot.toggle("color"), [false, false], 5],
      ["force off", () => slot.toggle("color", false), [false, false], 5],
      ["force on", () => slot.toggle("color", true), [true, false], 6]
    ];

    for (const [step, act, open, notified] of steps) {
      act();
      assert.deepEqual([slot.isOpen("color"), slot.isOpen("normal-map")], open, step);
      assert.deepEqual([changes, host.updateCount], [notified, notified], step);
    }
  });
});
