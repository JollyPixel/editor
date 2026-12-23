// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InputCombination } from "../../src/combination/index.ts";
import { AtomicInput } from "../../src/combination/conditions/index.ts";
import { stubCondition } from "./Combination.fixture.ts";
import { createInputFixture } from "../helpers/input.ts";
import { mockPlatform } from "../helpers/globals.ts";

describe("Controls.InputCombination", () => {
  test("isCombinedAction() only accepts a control followed by a known state", () => {
    for (const action of ["KeyA.pressed", "left.down", "A.released"]) {
      assert.equal(InputCombination.isCombinedAction(action), true, action);
    }
    for (const action of ["KeyA", 42, "KeyA.held", "KeyA.", ".down", "KeyA.down.up"]) {
      assert.equal(InputCombination.isCombinedAction(action), false, String(action));
    }
  });

  test("key(), mouse() and gamepad() follow each state of their control", () => {
    const { input, canvas, keys, plug } = createInputFixture();
    const pad = plug();
    const { key, mouse, gamepad } = InputCombination;
    const conditions = {
      down: [key("KeyA", "down"), key("A.down"), mouse("left.down"), gamepad(0, 0, "down")],
      pressed: [key("KeyA"), new AtomicInput("key", "KeyA"), mouse("left"), gamepad(0, "A")],
      released: [key("KeyA.released"), mouse("left", "released"), gamepad(0, "A", "released")]
    };
    function assertStates(expected: Record<keyof typeof conditions, boolean>) {
      input.update();
      for (const [state, value] of Object.entries(expected)) {
        for (const condition of conditions[state as keyof typeof conditions]) {
          assert.equal(condition.evaluate(input), value, state);
        }
      }
      assert.equal(mouse("ANY", "down").evaluate(input), expected.down);
    }

    assertStates({ down: false, pressed: false, released: false });

    keys("+KeyA");
    canvas.dispatchMouseEvent("mousedown");
    pad.buttons[0] = { pressed: true, value: 1 };
    assertStates({ down: true, pressed: true, released: false });
    assertStates({ down: true, pressed: false, released: false });

    keys("-KeyA");
    canvas.dispatchMouseEvent("mouseup");
    pad.buttons[0] = { pressed: false, value: 0 };
    assertStates({ down: false, pressed: false, released: true });
  });

  test("composite helpers mix conditions, presets and dot-path actions", () => {
    const { input, keys } = createInputFixture();
    keys("+ControlRight +KeyS");

    const { Control } = InputCombination;
    assert.equal(InputCombination.all(Control, "KeyS.down").evaluate(input), true);
    assert.equal(InputCombination.all(Control, "KeyB.down").evaluate(input), false);
    assert.equal(InputCombination.atLeastOne("KeyB.down", Control).evaluate(input), true);
    assert.equal(InputCombination.none("KeyB.down", stubCondition(false)).evaluate(input), true);
    assert.equal(InputCombination.none("KeyS.down").evaluate(input), false);
  });

  test("sequence() and sequenceWithTimeout() match their steps in order", () => {
    const { input, keys } = createInputFixture();
    keys("+KeyA");

    for (const sequence of [
      InputCombination.sequence("KeyA.down", stubCondition(true)),
      InputCombination.sequenceWithTimeout(50, "KeyA.down", stubCondition(true))
    ]) {
      assert.equal(sequence.evaluate(input), false);
      assert.equal(sequence.evaluate(input), true);
    }
  });

  test("hold() enters on a key press, or its entry, and lasts while it is sustained", () => {
    const { input, keys } = createInputFixture();
    const { entry, sustain } = InputCombination.hold("ControlLeft");
    keys("+ControlLeft");
    assert.deepEqual([entry.evaluate(input), sustain.evaluate(input)], [false, true]);
    input.update();
    assert.deepEqual([entry.evaluate(input), sustain.evaluate(input)], [true, true]);

    const conditions = [stubCondition(true), stubCondition(false)] as const;
    const hold = InputCombination.hold(...conditions);
    assert.equal(hold.evaluate(input), false);
    hold.reset();
    assert.deepEqual(conditions.map(({ resetCalls }) => resetCalls), [1, 1]);
    assert.throws(() => Reflect.apply(InputCombination.hold, null, [conditions[0]]), TypeError);
  });

  test("presets alias both physical keys in the down state", () => {
    const presets = {
      Control: ["ControlLeft", "ControlRight"],
      Shift: ["ShiftLeft", "ShiftRight"],
      Alt: ["AltLeft", "AltRight"],
      Meta: ["MetaLeft", "MetaRight"],
      Enter: ["Enter", "NumpadEnter"],
      MoveUp: ["KeyW", "ArrowUp"],
      MoveDown: ["KeyS", "ArrowDown"],
      MoveLeft: ["KeyA", "ArrowLeft"],
      MoveRight: ["KeyD", "ArrowRight"]
    } as const;

    for (const [name, keys] of Object.entries(presets)) {
      const preset = InputCombination[name as keyof typeof presets];
      assert.deepEqual([preset.state, preset.keys], ["down", keys]);
    }
  });

  for (const [platform, alias] of [["MacIntel", "Meta"], ["Win32", "Control"]] as const) {
    test(`Mod aliases ${alias} on ${platform}`, async(t) => {
      mockPlatform(t, platform);
      const specifier = `../../src/combination/InputCombination.ts?${platform}`;
      const fresh: { InputCombination: typeof InputCombination; } = await import(specifier);

      assert.deepEqual(fresh.InputCombination.Mod.keys, InputCombination[alias].keys);
    });
  }
});
