// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { TextEdit } from "#src/model/TextEdit.ts";
import { TextEditMismatchError } from "#src/model/errors/TextEditMismatchError.ts";
import {
  editFromSteps,
  editStepsArbitrary,
  textArbitrary
} from "../helpers/edits.ts";

// CONSTANTS
const { insertion, deletion } = TextEdit;

function converge(
  text: string,
  later: TextEdit,
  earlier: TextEdit
): string {
  const { edit, earlier: rebased } = later.rebaseOnto(earlier);
  const converged = edit.applyTo(earlier.applyTo(text));
  assert.equal(rebased.applyTo(later.applyTo(text)), converged);

  return converged;
}

describe("TextEdit", () => {
  test("applies its changes in order, or refuses the text they do not match", () => {
    const edit = new TextEdit([
      { at: 6, delete: "world" },
      { at: 6, insert: "there" },
      { at: 0, insert: "> " }
    ]);

    assert.equal(edit.applyTo("hello world"), "> hello there");
    for (const misfit of [edit, insertion(6, "x"), insertion(-1, "x"), insertion(0.5, "x")]) {
      assert.equal(misfit.fits("hello"), false);
      assert.throws(() => misfit.applyTo("hello"), TextEditMismatchError);
    }
  });

  test("between() ends a repeated typed character at the caret", () => {
    assert.deepEqual(TextEdit.between("aa", "aaa", 2).toJSON(), [{ at: 1, insert: "a" }]);
  });

  test("then() folds typing and deleting into one change", () => {
    for (const [first, next, folded] of [
      [insertion(0, "ab"), insertion(2, "c"), [{ at: 0, insert: "abc" }]],
      [insertion(0, "abc"), deletion(2, "c"), [{ at: 0, insert: "ab" }]],
      [insertion(0, "a"), deletion(0, "a"), []],
      [deletion(2, "c"), deletion(1, "b"), [{ at: 1, delete: "bc" }]],
      [deletion(1, "b"), deletion(1, "c"), [{ at: 1, delete: "bc" }]]
    ] as const) {
      assert.deepEqual(first.then(next).toJSON(), folded);
    }
  });

  test("rebaseOnto() keeps every concurrent insertion, a pending one before a committed one", () => {
    assert.equal(converge("abcd", insertion(2, "L"), insertion(2, "E")), "abLEcd");
    assert.equal(converge("abcde", deletion(1, "bcd"), insertion(2, "X")), "aXe");
    assert.equal(converge("abcde", deletion(1, "bc"), deletion(2, "cd")), "ae");
  });

  test("mapPosition() keeps a caret on the same character", () => {
    const edit = new TextEdit([
      { at: 0, insert: "12" },
      { at: 4, delete: "cd" }
    ]);

    assert.deepEqual([1, 3, 5].map((position) => edit.mapPosition(position)), [3, 4, 5]);
    assert.equal(insertion(1, "x").mapPosition(1), 2);
    assert.equal(insertion(1, "x").mapPosition(1, "before"), 1);
  });

  test("random edits converge, invert and compose", () => {
    fc.assert(fc.property(
      textArbitrary,
      editStepsArbitrary,
      editStepsArbitrary,
      (text, firstSteps, secondSteps) => {
        const first = editFromSteps(text, firstSteps);
        const afterFirst = first.applyTo(text);
        const second = editFromSteps(afterFirst, secondSteps);

        converge(text, editFromSteps(text, secondSteps), first);
        assert.equal(first.invert().applyTo(afterFirst), text);
        assert.equal(first.then(second).applyTo(text), second.applyTo(afterFirst));
      }
    ));
  });
});
