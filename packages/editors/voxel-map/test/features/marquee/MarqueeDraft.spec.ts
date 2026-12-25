// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { MarqueeDraft } from "../../../src/features/marquee/MarqueeDraft.ts";
import { cell } from "../../helpers/voxels.ts";

describe("MarqueeDraft", () => {
  test("spans every axis from the pressed cell to the corner, below the start too", () => {
    const draft = MarqueeDraft.begin("Ground", cell(2, 1, 2));

    assert.deepEqual(draft.region.toJSON(), {
      min: cell(2, 1, 2),
      max: cell(3, 2, 3)
    });
    assert.deepEqual(draft.stretchedTo(cell(-1, -2, 3)).region.toJSON(), {
      min: cell(-1, -2, 2),
      max: cell(3, 2, 4)
    });
  });

  test("compares by layer and region", () => {
    const draft = MarqueeDraft.begin("Ground", cell(0, 0, 0));

    assert.ok(draft.stretchedTo(cell(0, 0, 0)).equals(draft));
    assert.ok(!draft.stretchedTo(cell(0, 1, 0)).equals(draft));
    assert.ok(!MarqueeDraft.begin("Roof", cell(0, 0, 0)).equals(draft));
  });
});
