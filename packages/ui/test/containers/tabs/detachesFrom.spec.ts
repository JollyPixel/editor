// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  TAB_DETACH_DISTANCE,
  detachesFrom,
  type StripBounds
} from "../../../src/containers/tabs/detachesFrom.ts";

// CONSTANTS
const kStrip: StripBounds = {
  top: 100,
  right: 600,
  bottom: 130,
  left: 200
};

describe("detachesFrom", () => {
  test("a horizontal strip lets go once the pointer is past the distance above or below it", () => {
    assert.equal(detachesFrom(kStrip, 400, 130 + TAB_DETACH_DISTANCE, "horizontal"), false);
    assert.equal(detachesFrom(kStrip, 400, 131 + TAB_DETACH_DISTANCE, "horizontal"), true);
    assert.equal(detachesFrom(kStrip, 400, 99 - TAB_DETACH_DISTANCE, "horizontal"), true);
  });

  test("a horizontal strip keeps the tab while the pointer runs past its ends", () => {
    assert.equal(detachesFrom(kStrip, 0, 115, "horizontal"), false);
    assert.equal(detachesFrom(kStrip, 2000, 115, "horizontal"), false);
  });

  test("a vertical strip lets go beside it, not above or below", () => {
    assert.equal(detachesFrom(kStrip, 601 + TAB_DETACH_DISTANCE, 115, "vertical"), true);
    assert.equal(detachesFrom(kStrip, 199 - TAB_DETACH_DISTANCE, 115, "vertical"), true);
    assert.equal(detachesFrom(kStrip, 400, 0, "vertical"), false);
  });
});
