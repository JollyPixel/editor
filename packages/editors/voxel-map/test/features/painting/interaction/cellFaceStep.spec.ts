// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { cellFaceStep } from "../../../../src/features/painting/interaction/cellFaceStep.ts";
import { cell } from "../../../helpers/voxels.ts";

// CONSTANTS
const kCell = cell(0, 0, 0);

describe("cellFaceStep", () => {
  const cases = [
    ["from above", cell(0.5, 5, 0.5), cell(0, -1, 0), kCell, cell(0, 1, 0)],
    ["from below", cell(0.5, -5, 0.5), cell(0, 1, 0), kCell, cell(0, -1, 0)],
    ["from the north", cell(0.5, 0.5, -5), cell(0, 0, 1), kCell, cell(0, 0, -1)],
    ["from the east", cell(5, 0.5, 0.5), cell(-1, 0, 0), kCell, cell(1, 0, 0)],
    ["shallow downward aim", cell(0.5, 2, -4), cell(0, -0.3, 0.95), kCell, cell(0, 0, -1)],
    ["steep downward aim", cell(0.5, 4, -1), cell(0, -0.9, 0.44), kCell, cell(0, 1, 0)],
    ["offset cell", cell(2.5, 3.5, -5), cell(0, 0, 1), cell(2, 3, 4), cell(0, 0, -1)],
    ["ray missing the cell", cell(5.5, 0.5, -5), cell(0, 0, 1), kCell, null],
    ["ray starting inside the cell", cell(0.5, 0.5, 0.5), cell(0, 0, 1), kCell, null],
    ["cell behind the ray", cell(0.5, 0.5, 5), cell(0, 0, 1), kCell, null]
  ] as const;

  test("steps toward the face the ray enters, if it enters one", () => {
    for (const [title, origin, direction, target, step] of cases) {
      assert.deepEqual(cellFaceStep({ origin, direction }, target), step, title);
    }
  });
});
