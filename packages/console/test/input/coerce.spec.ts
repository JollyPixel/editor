// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  ArgDef,
  ConsoleScalar
} from "#src/index.ts";
import {
  coerce,
  coerceBoolean,
  coerceList,
  coerceNumber,
  formatValue
} from "#src/input/coerce.ts";
import { InvalidValueError } from "#src/input/errors/InvalidValueError.ts";

// CONSTANTS
const kEnum: ArgDef = {
  name: "value",
  type: "enum",
  enumValues: ["rotateY", "fixed"]
};

function keep(
  item: string
): string {
  return item;
}

function accepts(
  type: "string" | "number" | "boolean",
  cases: Record<string, ConsoleScalar>
): void {
  for (const [literal, expected] of Object.entries(cases)) {
    assert.equal(coerce(literal, { name: "value", type }), expected, literal);
  }
}

describe("coerce", () => {
  test("accepts the literals of each type", () => {
    accepts("string", { "anything goes": "anything goes", "": "" });
    accepts("number", { 3: 3, "-2.5": -2.5, "1e3": 1000, " 4 ": 4 });
    accepts("boolean", { true: true, 1: true, Yes: true, y: true, " on ": true });
    accepts("boolean", { FALSE: false, 0: false, NO: false, n: false, off: false });
    assert.equal(coerce("rotatey", kEnum), "rotateY");
  });

  test("rejects anything else", () => {
    for (const literal of ["", "  ", "abc", "Infinity", "NaN"]) {
      assert.throws(() => coerceNumber(literal), InvalidValueError, literal);
    }
    for (const literal of ["yep", "", "2"]) {
      assert.throws(() => coerceBoolean(literal), InvalidValueError, literal);
    }
    assert.throws(() => coerce("spin", kEnum), {
      message: "Expected one of rotateY, fixed, got \"spin\""
    });
  });
});

describe("lists", () => {
  test("coerce splits on spaces outside quotes and coerces every item", () => {
    const cases: [string, string[]][] = [
      ["  Mod+y   Mod+Shift+z  ", ["Mod+y", "Mod+Shift+z"]],
      ["\"two words\" a,b", ["two words", "a,b"]],
      ["\"say \\\"hi\\\"\"", ["say \"hi\""]],
      ["", []],
      ["\"\"", []]
    ];
    for (const [literal, expected] of cases) {
      assert.deepEqual(coerceList(literal, keep), expected, literal);
    }
    assert.deepEqual(coerceList("1 -2.5 1e3", coerceNumber), [1, -2.5, 1000]);
    assert.deepEqual(coerceList("yes off 1", coerceBoolean), [true, false, true]);
  });

  test("coerce rejects an empty, unterminated or mistyped item", () => {
    const cases: [string, (item: string) => ConsoleScalar, string][] = [
      ["a \"\"", keep, "a list without empty items, got \"a \"\"\""],
      ["a \"b", keep, "a closing quote, got \"a \"b\""],
      ["1 two", coerceNumber, "a number, got \"two\""],
      ["true maybe", coerceBoolean, "a boolean (true, false, yes, no, on, off, 1, 0), got \"maybe\""]
    ];
    for (const [literal, coerceItem, message] of cases) {
      assert.throws(() => coerceList(literal, coerceItem), {
        name: "InvalidValueError",
        message: `Expected ${message}`
      });
    }
  });

  test("formatValue writes a literal that reads back to the same list", () => {
    for (const value of [["Mod+y", "z"], ["two words", "say \"hi\"", "back\\slash", "\"lead", "a,b"], []]) {
      assert.deepEqual(coerceList(formatValue(value), keep), value);
    }
    assert.equal(formatValue([1, -2.5]), "1 -2.5");
  });
});
