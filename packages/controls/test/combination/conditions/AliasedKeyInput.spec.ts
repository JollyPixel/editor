// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { KeyCode } from "../../../src/index.ts";
import { AliasedKeyInput } from "../../../src/combination/conditions/index.ts";
import { createInputFixture } from "../../helpers/input.ts";

describe("Controls.AliasedKeyInput", () => {
  const cases: Array<[string, Array<[changes: string, states: string]>]> = [
    ["pressed fires for the first alias down, released for the last one up", [
      ["", ""],
      ["+ShiftLeft", "down pressed"],
      ["", "down"],
      ["+ShiftRight", "down"],
      ["-ShiftLeft", "down"],
      ["-ShiftRight", "released"],
      ["", ""]
    ]],
    ["both aliases pressed in one frame fire pressed once", [
      ["+ShiftLeft +ShiftRight", "down pressed"], ["", "down"]
    ]],
    ["swapping aliases in one frame produces no edge", [
      ["+ShiftLeft", "down pressed"], ["-ShiftLeft +ShiftRight", "down"]
    ]],
    ["pressing a held alias again in one frame produces no edge", [
      ["+ShiftLeft", "down pressed"], ["-ShiftLeft +ShiftLeft", "down"]
    ]],
    ["a tap then a hold in one frame fires pressed", [
      ["+ShiftLeft -ShiftLeft +ShiftLeft", "down pressed"]
    ]],
    ["a tap between two frames fires pressed and released once", [
      ["+ShiftLeft -ShiftLeft", "pressed released"], ["", ""]
    ]]
  ];
  for (const [name, frames] of cases) {
    test(name, () => {
      const { input, keys } = createInputFixture();
      const condition = new AliasedKeyInput(["ShiftLeft", "ShiftRight"]);

      for (const [changes, states] of frames) {
        keys(changes);
        input.update();

        assert.equal(
          (["down", "pressed", "released"] as const)
            .filter((state) => condition[state].evaluate(input))
            .join(" "),
          states
        );
      }
    });
  }

  test("defaults to down and shares one instance per state across the family", () => {
    const condition = new AliasedKeyInput(["KeyW", "ArrowUp"]);

    assert.equal(condition.state, "down");
    assert.equal(condition.down, condition);
    assert.equal(condition.pressed, condition.pressed);
    assert.equal(condition.pressed.released.down, condition);
    assert.equal(condition.released.state, "released");
  });

  test("resolves shorthands, drops duplicates and copies its keys", () => {
    const keys: Array<KeyCode | "W"> = ["W", "KeyW", "ArrowUp"];
    const condition = new AliasedKeyInput(keys);
    keys.push("KeyB");
    condition.keys.push("KeyC");

    assert.deepEqual(condition.keys, ["KeyW", "ArrowUp"]);
  });

  test("resolves a key resolver once, on first use, for the whole family", (t) => {
    const { input, keys } = createInputFixture();
    const resolveKeys = t.mock.fn((): KeyCode[] => ["MetaLeft", "MetaRight"]);
    const condition = new AliasedKeyInput(resolveKeys);
    assert.equal(resolveKeys.mock.callCount(), 0);

    keys("+MetaRight");
    input.update();
    assert.equal(condition.evaluate(input), true);
    assert.equal(condition.pressed.evaluate(input), true);
    assert.equal(resolveKeys.mock.callCount(), 1);
  });
});
