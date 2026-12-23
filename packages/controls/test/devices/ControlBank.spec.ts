// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ControlBank } from "../../src/devices/ControlBank.ts";

function change(
  bank: ControlBank<string>,
  changes: string
): void {
  for (const [, sign, control] of changes.matchAll(/([+*-])(\w+)/g)) {
    const methods = { "+": "press", "-": "release", "*": "repeat" } as const;
    bank[methods[sign as keyof typeof methods]](control);
  }
}

function states(
  bank: ControlBank<string>,
  control = "a"
): string {
  const names = [
    bank.isDown(control) && "down",
    bank.wasDownBefore(control) && "before",
    bank.wasPressed(control) && "pressed",
    bank.wasRepeated(control) && "repeated",
    bank.wasReleased(control) && "released",
    bank.active && "active"
  ];

  return names.filter(Boolean).join(" ");
}

describe("Controls.ControlBank", () => {
  const cases: Array<[string, Array<[changes: string, states: string]>]> = [
    ["a press and a release are edges for one publish", [
      ["+a", "down pressed active"],
      ["", "down before active"],
      ["-a", "before released active"],
      ["", ""]
    ]],
    ["a tap between two samples reports both edges", [["+a -a", "pressed released active"], ["", ""]]],
    ["a repeat is an edge of its own and leaves the press alone", [
      ["+a", "down pressed active"],
      ["+a *a", "down before repeated active"]
    ]]
  ];
  for (const [name, frames] of cases) {
    test(name, () => {
      const bank = new ControlBank<string>();
      for (const [changes, expected] of frames) {
        change(bank, changes);
        bank.sample();
        bank.publish("step");
        assert.equal(states(bank), expected);
      }
    });
  }

  test("each reader takes an edge once, even across samples it skipped", () => {
    const bank = new ControlBank<string>();
    change(bank, "+a");
    assert.equal(states(bank), "down before");
    bank.sample();
    bank.publish("frame");
    assert.equal(states(bank), "down pressed active");

    change(bank, "-a +tapped");
    bank.sample();
    change(bank, "+a -tapped +tapped");
    bank.sample();
    bank.publish("frame");
    assert.equal(states(bank), "down before pressed released active");
    assert.equal(states(bank, "tapped"), "down pressed released active");

    bank.publish("step");
    assert.equal(states(bank), "down pressed released active");
    bank.publish("step");
    assert.equal(states(bank), "down before active");
  });

  test("ANY and NONE match the held controls and each edge", () => {
    const bank = new ControlBank<string>();
    assert.deepEqual([bank.isDown("NONE"), bank.isDown("ANY")], [true, false]);

    change(bank, "+a");
    bank.sample();
    bank.publish("step");
    assert.deepEqual([bank.isDown("NONE"), bank.isDown("ANY")], [false, true]);
    assert.deepEqual([bank.wasPressed("ANY"), bank.wasReleased("NONE")], [true, true]);
  });

  test("releaseAll() publishes an edge for each control, reset() drops them", () => {
    const bank = new ControlBank<string>();
    change(bank, "+a +b");
    bank.sample();
    bank.publish("step");
    bank.releaseAll();
    bank.sample();
    bank.publish("step");
    assert.equal(states(bank, "a"), "before released active");
    assert.equal(states(bank, "b"), "before released active");

    change(bank, "+a");
    bank.sample();
    bank.reset();
    bank.publish("step");
    assert.equal(states(bank), "");
  });
});
