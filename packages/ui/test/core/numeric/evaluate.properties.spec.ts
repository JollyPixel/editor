// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { evaluate } from "../../../src/core/numeric/evaluate.ts";

// CONSTANTS
type Operator = "+" | "-" | "*" | "/";

type Expression =
  | {
    kind: "number";
    value: number;
  }
  | {
    kind: "negate";
    operand: Expression;
  }
  | {
    kind: "binary";
    operator: Operator;
    left: Expression;
    right: Expression;
  };

const kPrecedence: Record<Operator, number> = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2
};

const kExpression = fc.letrec<{ expression: Expression; }>((tie) => {
  return {
    expression: fc.oneof(
      { depthSize: "small", withCrossShrink: true },
      fc.record({
        kind: fc.constant("number" as const),
        value: fc.oneof(fc.nat({ max: 99 }), fc.constantFrom(0.5, 0.25, 1.5, 12.75))
      }),
      fc.record({
        kind: fc.constant("negate" as const),
        operand: tie("expression")
      }),
      fc.record({
        kind: fc.constant("binary" as const),
        operator: fc.constantFrom<Operator>("+", "-", "*", "/"),
        left: tie("expression"),
        right: tie("expression")
      })
    )
  };
}).expression;

const kSpacing = fc.constantFrom("", " ", "  ", "\t");

class DivisionByZero extends Error {}

function computed(
  expression: Expression
): number {
  switch (expression.kind) {
    case "number":
      return expression.value;
    case "negate":
      return -computed(expression.operand);
    default: {
      const left = computed(expression.left);
      const right = computed(expression.right);
      switch (expression.operator) {
        case "+": return left + right;
        case "-": return left - right;
        case "*": return left * right;
        default:
          if (right === 0) {
            throw new DivisionByZero();
          }

          return left / right;
      }
    }
  }
}

function printed(
  expression: Expression,
  space: string
): string {
  switch (expression.kind) {
    case "number":
      return String(expression.value);
    case "negate":
      return expression.operand.kind === "binary" ?
        `-(${printed(expression.operand, space)})` :
        `-${space}${printed(expression.operand, space)}`;
    default: {
      const precedence = kPrecedence[expression.operator];
      const { left, right } = expression;
      const leftText = left.kind === "binary" && kPrecedence[left.operator] < precedence ?
        `(${printed(left, space)})` :
        printed(left, space);
      const rightText = right.kind === "binary" && kPrecedence[right.operator] <= precedence ?
        `(${printed(right, space)})` :
        printed(right, space);

      return `${leftText}${space}${expression.operator}${space}${rightText}`;
    }
  }
}

describe("evaluate properties", () => {
  test("a finite number written plainly evaluates to itself, with a dot or a comma", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (value) => {
        const text = String(value);
        const expected = Object.is(value, -0) ? 0 : value;

        assert.deepEqual(evaluate(text), {
          ok: true,
          value: expected
        });
        assert.deepEqual(evaluate(text.replace(".", ",")), {
          ok: true,
          value: expected
        });
      })
    );
  });

  test("an expression evaluates with the usual precedence, left to right", () => {
    fc.assert(
      fc.property(kExpression, kSpacing, (expression, space) => {
        const text = printed(expression, space);
        let expected: number;
        try {
          expected = computed(expression);
        }
        catch (error) {
          assert.ok(error instanceof DivisionByZero);
          assert.deepEqual(evaluate(text), {
            ok: false,
            error: "Division by zero"
          });

          return;
        }

        const result = evaluate(text);
        if (Number.isFinite(expected)) {
          assert.ok(result.ok, `${text} failed: ${result.ok ? "" : result.error}`);
          assert.ok(Object.is(result.value, expected) || result.value === expected, text);
        }
        else {
          assert.strictEqual(result.ok, false);
        }
      })
    );
  });

  test("any input gives a finite value or an error, never a throw", () => {
    fc.assert(
      fc.property(
        fc.string({
          unit: fc.constantFrom(..."0123456789.,+-*/() eE\tx"),
          maxLength: 24
        }),
        (text) => {
          const result = evaluate(text);
          if (result.ok) {
            assert.ok(Number.isFinite(result.value));
          }
          else {
            assert.ok(result.error.length > 0);
          }
        }
      )
    );
  });
});
