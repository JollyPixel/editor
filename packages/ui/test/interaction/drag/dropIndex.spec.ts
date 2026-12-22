// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  resolveDropIndex,
  type DropCandidate
} from "../../../src/interaction/drag/dropIndex.ts";

// CONSTANTS
const kStack: DropCandidate[] = [
  { start: 0, size: 100 },
  { start: 100, size: 100 },
  { start: 200, size: 100 }
];

describe("Interaction.resolveDropIndex", () => {
  const cases: [
    title: string,
    current: number | undefined,
    deadBand: number | undefined,
    steps: [position: number, index: number][]
  ][] = [
    ["counts every midpoint passed", undefined, undefined, [[49, 0], [51, 1], [151, 2], [251, 3]]],
    ["holds the current index inside the dead band only", 0, undefined, [[53, 0], [57, 1], [260, 3]]],
    ["holds it from the other side too", 1, undefined, [[47, 1], [43, 0]]],
    ["honours a wider dead band", 0, 20, [[60, 0]]],
    ["honours an empty dead band", 0, 0, [[60, 1]]],
    ["ignores a current index past the candidates", 9, undefined, [[51, 1]]],
    ["ignores a negative current index", -1, undefined, [[51, 1]]]
  ];
  for (const [title, current, deadBand, steps] of cases) {
    test(title, () => {
      for (const [position, index] of steps) {
        assert.equal(
          resolveDropIndex({
            position,
            candidates: kStack,
            current,
            deadBand
          }),
          index,
          `at ${position}`
        );
      }
    });
  }

  test("does not oscillate while a hand jitters on a boundary", () => {
    let index = 0;
    for (const position of [51, 49, 52, 48, 53, 47]) {
      index = resolveDropIndex({
        position,
        candidates: kStack,
        current: index
      });
    }

    assert.equal(index, 0);
  });
});
