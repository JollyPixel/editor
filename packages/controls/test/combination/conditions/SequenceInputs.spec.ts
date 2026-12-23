// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SequenceInputs,
  type InputCondition
} from "../../../src/combination/conditions/index.ts";
import { InputCombination } from "../../../src/combination/index.ts";
import { stubCondition } from "../Combination.fixture.ts";
import { createInputFixture } from "../../helpers/input.ts";

// CONSTANTS
const kTimeoutMs = 100;

type Frame = [changes: string, matches?: boolean, elapsedMs?: number];

describe("Controls.SequenceInputs", () => {
  const { hold, key } = InputCombination;
  const letters = [key("KeyA"), key("KeyB")];
  const held = [hold("ControlLeft"), hold("AltLeft"), key("KeyX")];
  const cases: Array<[string, InputCondition[], Frame[]]> = [
    ["matches steps pressed in order within the timeout", letters, [
      ["+KeyA"], ["+KeyB", true, kTimeoutMs]
    ]],
    ["restarts once the timeout between steps elapses", letters, [
      ["+KeyA"], ["+KeyB", false, kTimeoutMs + 1], ["-KeyA -KeyB"], ["+KeyA"], ["+KeyB", true]
    ]],
    ["advances a single non-held step per evaluation", [key("KeyA"), key("KeyA")], [
      ["+KeyA"]
    ]],
    ["matches held steps in order, without expiring while they are held", held, [
      ["+ControlLeft"], ["", false, 1_000], ["+AltLeft", false, 1_000], ["+KeyX", true, 1_000]
    ]],
    ["fires on each final press while steps held in one frame stay held", held, [
      ["+ControlLeft +AltLeft"], ["+KeyX", true], ["-KeyX", false, 1_000], ["+KeyX", true, 1_000]
    ]],
    ["rejects held steps pressed out of order", held, [
      ["+AltLeft"], ["+ControlLeft"], ["+KeyX"]
    ]],
    ["rolls back to the first released held step", held, [
      ["+ControlLeft"], ["+AltLeft"], ["-AltLeft"], ["+KeyX"], ["-KeyX +AltLeft"], ["+KeyX", true]
    ]],
    ["restarts when the first held step is released", held, [
      ["+ControlLeft"], ["+AltLeft"], ["-ControlLeft"], ["+KeyX"]
    ]],
    [
      "times out back to the step after the last held one",
      [hold("ControlLeft"), key("KeyK"), key("KeyC")],
      [["+ControlLeft"], ["+KeyK"], ["-KeyK +KeyC", false, 200], ["-KeyC +KeyK"], ["-KeyK +KeyC", true]]
    ]
  ];

  for (const [name, conditions, frames] of cases) {
    test(name, () => {
      const { input, keys } = createInputFixture();
      let time = 0;
      const sequence = new SequenceInputs(conditions, kTimeoutMs, () => time);

      for (const [changes, matches = false, elapsedMs = 16] of frames) {
        keys(changes);
        time += elapsedMs;
        input.update();
        assert.equal(sequence.evaluate(input), matches, changes);
      }
    });
  }

  test("reset() restarts the sequence and resets every condition", () => {
    const { input } = createInputFixture();
    const conditions = [stubCondition(true), stubCondition(true)];
    const sequence = new SequenceInputs(conditions, kTimeoutMs, () => 0);

    sequence.evaluate(input);
    sequence.reset();

    assert.deepEqual(conditions.map(({ resetCalls }) => resetCalls), [1, 1]);
    assert.deepEqual([sequence.evaluate(input), sequence.evaluate(input)], [false, true]);
  });
});
