// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import { NumericRange } from "../src/core/numeric/NumericRange.ts";
import { evaluate } from "../src/core/numeric/evaluate.ts";
import { valueFromDelta } from "../src/core/numeric/valueFromDelta.ts";
import {
  BATCH,
  createBatch,
  type Rng
} from "./_fixtures.ts";

// CONSTANTS
const kRange = new NumericRange({
  step: 0.1,
  min: -1000,
  max: 1000
});
const kNarrow = new NumericRange({
  step: 0.1,
  min: -50,
  max: 50
});
const kUnit = new NumericRange({ step: 1 });
const kCents = new NumericRange({ step: 0.01 });

const suite = defineSuite("numeric", (bench) => {
  const plain = createBatch((rng) => (rng() * 200 - 100).toFixed(2));
  const expressions = createBatch(expression);
  const integers = createBatch((rng) => Math.round(rng() * 400 - 200));
  const decimals = createBatch((rng) => Math.round(rng() * 1e4) / 100);
  const doubles = createBatch((rng) => rng() * 100);
  const deltas = createBatch((rng) => Math.round(rng() * 400 - 200));

  bench
    .add("evaluate plain", () => sumBy(plain, (text) => valueOf(evaluate(text))))
    .add("evaluate expression", () => sumBy(expressions, (text) => valueOf(evaluate(text))))
    .add("NumericRange.parse", () => sumBy(
      expressions,
      (text) => valueOf(kRange.parse(text))
    ))
    .add("NumericRange.format integer step 1", () => sumBy(
      integers,
      (value) => kUnit.format(value).length
    ))
    .add("NumericRange.format 2dp step 0.01", () => sumBy(
      decimals,
      (value) => kCents.format(value).length
    ))
    .add("NumericRange.format double step 0.01", () => sumBy(
      doubles,
      (value) => kCents.format(value).length
    ))
    .add("NumericRange.quantize step 0.1", () => sumBy(
      doubles,
      (value) => kNarrow.quantize(value)
    ))
    .add("valueFromDelta", () => sumBy(
      deltas,
      (deltaPx) => valueFromDelta({
        start: 1.25,
        deltaPx,
        step: 0.05
      })
    ))
    .add("valueFromDelta known precision", () => sumBy(
      deltas,
      (deltaPx) => valueFromDelta({
        start: 1.25,
        deltaPx,
        step: 0.05,
        precision: 2
      })
    ));
}, { opsPerIteration: BATCH });

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}

function expression(
  rng: Rng
): string {
  const a = (rng() * 100).toFixed(1);
  const b = Math.round(rng() * 9) + 1;
  const c = (rng() * 10).toFixed(2);

  return `(${a} + ${b}) * -${c} / 4`;
}

function valueOf(
  result: { ok: true; value: number; } | { ok: false; } | null
): number {
  return result?.ok ? result.value : 0;
}

function sumBy<T>(
  items: T[],
  read: (item: T) => number
): number {
  let sum = 0;
  for (const item of items) {
    sum += read(item);
  }

  return sum;
}
