// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AllInputs,
  AtLeastOneInput,
  bindInputCondition,
  NoneInputs
} from "../../../src/combination/conditions/index.ts";
import { stubCondition } from "../Combination.fixture.ts";
import { createInputFixture } from "../../helpers/input.ts";

describe("Controls.InputCondition composites", () => {
  for (const { Composite, both, one, neither } of [
    { Composite: AllInputs, both: true, one: false, neither: false },
    { Composite: AtLeastOneInput, both: true, one: true, neither: false },
    { Composite: NoneInputs, both: false, one: false, neither: true }
  ]) {
    test(`${Composite.name} combines its conditions and resets each`, () => {
      const { input } = createInputFixture();
      function evaluate(...results: boolean[]) {
        return new Composite(results.map(stubCondition)).evaluate(input);
      }

      assert.equal(evaluate(true, true), both);
      assert.equal(evaluate(true, false), one);
      assert.equal(evaluate(false, true), one);
      assert.equal(evaluate(false, false), neither);

      const conditions = [stubCondition(true), stubCondition(true)];
      new Composite(conditions).reset();
      assert.deepEqual(conditions.map(({ resetCalls }) => resetCalls), [1, 1]);
    });
  }

  test("bindInputCondition() evaluates and resets the condition it wraps", () => {
    const { input } = createInputFixture();
    const condition = stubCondition(true);
    const bound = bindInputCondition(condition, input);

    assert.equal(bound(), true);
    bound.reset();
    assert.equal(condition.resetCalls, 1);
  });
});
