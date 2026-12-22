// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  distance,
  prefixDistance
} from "#src/search/levenshtein.ts";

function reference(
  left: string,
  right: string
): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row++) {
    const current = [row];
    for (let column = 1; column <= right.length; column++) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + cost
      );
    }
    previous = current;
  }

  return previous[right.length];
}

function seeded(
  seed: number
) {
  let state = seed;
  function below(limit: number): number {
    state = (state * 1664525 + 1013904223) % 4294967296;

    return Math.floor(state / 4294967296 * limit);
  }

  return {
    below,
    word: (length: number) => Array.from({ length }, () => "abcd."[below(5)]).join("")
  };
}

test("distance matches the dynamic programming result on both sides of 32 characters", () => {
  assert.equal(distance("kitten", "sitting"), 3);
  assert.equal(distance("", "help"), 4);
  assert.equal(distance("help", ""), 4);

  const { below, word } = seeded(7);
  for (let run = 0; run < 300; run++) {
    const left = word(below(80));
    const right = word(below(80));

    assert.equal(distance(left, right), reference(left, right), `${left} / ${right}`);
  }
});

test("prefixDistance is the smallest distance to a text window of the allowed lengths", () => {
  assert.equal(prefixDistance("grwo", "brush.grow", 6, 3, 4), 1);
  assert.equal(prefixDistance("", "size", 0, 2, 4), 2);

  const { below, word } = seeded(11);
  for (let run = 0; run < 300; run++) {
    const pattern = word(1 + below(40));
    const text = word(below(50));
    const start = below(text.length + 1);
    const longest = below(text.length - start + 1);
    const shortest = below(longest + 1);

    let expected = Infinity;
    for (let length = shortest; length <= longest; length++) {
      expected = Math.min(expected, reference(pattern, text.slice(start, start + length)));
    }

    assert.equal(
      prefixDistance(pattern, text, start, shortest, longest),
      expected,
      `${pattern} / ${text} [${start}, ${shortest}..${longest}]`
    );
  }
});
