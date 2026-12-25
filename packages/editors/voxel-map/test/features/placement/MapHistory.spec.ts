// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { MapHistory } from "../../../src/features/placement/MapHistory.ts";
import {
  LOWER_CORNER,
  PlacementSession
} from "../../helpers/placement/PlacementSession.ts";
import { fillLayer } from "../../helpers/voxels.ts";

function setup() {
  const session = new PlacementSession();
  const { history: voxels, placement, map } = session;
  const history = new MapHistory({
    history: voxels,
    placement,
    access: map.access,
    context: map.editContext
  });
  fillLayer(session.world, "Ground", { "0,0,0": 1 });
  fillLayer(session.world, "Ground", { "1,0,0": 1 });

  return {
    session,
    placement,
    history,
    counts: () => [session.layer("Draft").voxelCount, session.layer("Ground").voxelCount]
  };
}

describe("MapHistory", () => {
  test("undo and redo while lifted put the region back, only redo steps too", () => {
    const { session, placement, history, counts } = setup();
    const { undoCount } = session;
    placement.liftRegion("Draft", LOWER_CORNER);

    assert.equal(history.undo(), true);
    assert.equal(placement.placing, false);
    assert.deepEqual(counts(), [4, 2]);
    assert.equal(session.undoCount, undoCount);

    assert.equal(history.undo(), true);
    assert.deepEqual(counts(), [4, 1]);

    placement.liftRegion("Draft", LOWER_CORNER);
    assert.equal(history.redo(), true);
    assert.equal(placement.placing, false);
    assert.deepEqual(counts(), [4, 2]);
  });

  test("reports the step counts of its scope on every change", () => {
    const { session, placement, history } = setup();
    const { undoCount } = session;
    const reported: number[][] = [];
    history.subscribe("change", (state) => reported.push([state.undoCount, state.redoCount]));
    placement.liftRegion("Draft", LOWER_CORNER);

    history.undo();
    history.undo();

    assert.deepEqual(reported, [[undoCount - 1, 1]]);
    assert.deepEqual(
      [history.state.undoCount, history.state.redoCount],
      [undoCount - 1, 1]
    );
  });
});
