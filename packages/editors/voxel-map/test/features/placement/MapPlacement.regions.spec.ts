// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { CellRegion } from "../../../src/features/placement/CellRegion.ts";
import {
  LOWER_CORNER,
  PlacementSession
} from "../../helpers/placement/PlacementSession.ts";
import {
  cell,
  packedCells,
  readCells,
  readPacked
} from "../../helpers/voxels.ts";

function setup() {
  const session = new PlacementSession();

  return {
    session,
    placement: session.placement,
    before: readPacked(session.world, "Draft"),
    readDraft: () => readCells(session.world, "Draft")
  };
}

describe("MapPlacement regions", () => {
  test("lifts the voxels inside the region out of the layer, framed by their content", () => {
    const { session, placement, readDraft } = setup();

    assert.equal(placement.liftRegion("Draft", LOWER_CORNER), true);

    assert.deepEqual(readDraft(), { "2,0,0": 1 });
    assert.equal(placement.lifted?.layerName, "Draft");
    assert.equal(session.current.template.voxelCount, 3);
    assert.deepEqual(session.current.bounds, {
      min: cell(0, 0, 0),
      size: cell(2, 2, 2)
    });
    assert.deepEqual(session.concealed, []);

    session.map.selection.selectVoxelLayer("Ground");
    assert.equal(session.current.target, "Draft");
  });

  test("lifts and moves only the voxels connected to a cell, as one undo step", () => {
    const { session, placement, before, readDraft } = setup();

    assert.equal(placement.liftConnected("Draft", cell(1, 0, 0)), true);
    assert.deepEqual(readDraft(), { "0,1,1": 3 });
    assert.deepEqual(session.current.bounds, {
      min: cell(0, 0, 0),
      size: cell(3, 1, 1)
    });

    placement.moveBoundsTo(cell(0, 0, 2));
    assert.equal(placement.commit(), true);
    assert.deepEqual(readDraft(), {
      "0,0,2": 1,
      "0,1,1": 3,
      "1,0,2": 2,
      "2,0,2": 1
    });

    session.undo();
    assert.deepEqual(readPacked(session.world, "Draft"), before);
  });

  test("refuses to lift nothing, or from a missing layer", () => {
    const { placement } = setup();
    const empty = CellRegion.spanning(cell(5, 0, 5), cell(6, 0, 6));

    assert.equal(placement.liftConnected("Draft", cell(5, 0, 5)), false);
    assert.equal(placement.liftConnected("Missing", cell(0, 0, 0)), false);
    assert.equal(placement.liftRegion("Draft", empty), false);
    assert.equal(placement.liftRegion("Missing", LOWER_CORNER), false);
    assert.equal(placement.placing, false);
  });

  test("moves the lifted voxels over cells they left or not, as one undo step", () => {
    const { session, placement, before, readDraft } = setup();
    placement.liftRegion("Draft", LOWER_CORNER);

    placement.moveBoundsTo(cell(1, 0, 0));

    assert.equal(placement.commit(), true);
    assert.equal(placement.current, null);
    assert.deepEqual(readDraft(), {
      "1,0,0": 1,
      "1,1,1": 3,
      "2,0,0": 2
    });

    session.undo();
    assert.deepEqual(readPacked(session.world, "Draft"), before);
  });

  test("turns the lifted voxels around their pivot and leaves the others", () => {
    const { session, placement, before } = setup();
    placement.liftRegion("Draft", LOWER_CORNER);
    placement.turn({ rotation: 1 });
    const { template, placement: turned } = session.current;

    placement.commit();

    assert.deepEqual(readPacked(session.world, "Draft"), {
      "2,0,0": before["2,0,0"],
      ...packedCells(template.placedVoxels(turned.position, turned.transform))
    });
  });

  test("deletes only the lifted voxels, as one undo step", () => {
    const { session, placement, before, readDraft } = setup();
    session.placeHouse();
    assert.equal(placement.deleteRegion(), false);
    assert.equal(placement.placing, true);

    placement.liftRegion("Draft", LOWER_CORNER);
    placement.moveBoundsTo(cell(8, 0, 8));
    assert.equal(placement.deleteRegion(), true);
    assert.equal(placement.placing, false);
    assert.deepEqual(readDraft(), { "2,0,0": 1 });

    session.undo();
    assert.deepEqual(readPacked(session.world, "Draft"), before);
  });

  const endings: [string, (session: PlacementSession) => void][] = [
    ["an unmoved commit", ({ placement }) => assert.equal(placement.commit(), true)],
    [
      "cancelling a moved region",
      ({ placement }) => {
        placement.moveBoundsTo(cell(8, 0, 8));
        assert.equal(placement.cancel(), true);
      }
    ],
    [
      "cancelLift, once",
      ({ placement }) => {
        assert.equal(placement.cancelLift(), true);
        assert.equal(placement.cancelLift(), false);
      }
    ],
    ["starting another placement", (session) => session.placeHouse(9, 0, 9)],
    ["disposing", ({ placement }) => placement.dispose()]
  ];

  for (const [ending, end] of endings) {
    test(`${ending} puts the lifted voxels back without writing history`, () => {
      const { session, placement, before } = setup();
      const { undoCount } = session;
      placement.liftRegion("Draft", LOWER_CORNER);

      end(session);

      assert.deepEqual(readPacked(session.world, "Draft"), before);
      assert.equal(placement.lifted, null);
      assert.equal(session.undoCount, undoCount);
    });
  }
});

describe("MapPlacement clipboard", () => {
  test("copies what floats, turned, and keeps the placement open", () => {
    const { session, placement } = setup();
    const changes: unknown[] = [];
    placement.clipboard.subscribe("change", (content) => changes.push(content));
    placement.liftConnected("Draft", cell(0, 0, 0));
    placement.turn({ rotation: 1 });

    assert.equal(placement.copy(), true);

    assert.equal(changes.length, 1);
    assert.deepEqual(placement.clipboard.content?.size, cell(1, 1, 3));
    assert.equal(session.current.kind, "region");
    assert.equal(session.layer("Draft").voxelCount, 1);

    session.map.editorMap.emit("reset");
    assert.equal(placement.clipboard.content, null);
  });

  test("cuts a lifted region, but not a template placement", () => {
    const { session, placement, readDraft } = setup();
    session.placeHouse(0, 4, 0);
    assert.equal(placement.cut(), false);
    assert.equal(placement.clipboard.content?.voxelCount, undefined);

    placement.liftRegion("Draft", LOWER_CORNER);
    assert.equal(placement.cut(), true);
    assert.equal(placement.clipboard.content?.voxelCount, 3);
    assert.equal(placement.placing, false);
    assert.deepEqual(readDraft(), { "2,0,0": 1 });
  });

  test("refuses to copy or paste without content", () => {
    const { placement } = setup();

    assert.equal(placement.copy(), false);
    assert.equal(placement.paste(cell(0, 0, 0)), false);
    assert.equal(placement.placing, false);
  });

  test("pasting commits a moved lift, then floats the copy into the selected layer", () => {
    const { session, placement, readDraft } = setup();
    session.map.selection.selectVoxelLayer("Draft");
    placement.liftConnected("Draft", cell(0, 0, 0));
    placement.copy();
    placement.moveBoundsTo(cell(0, 0, 3));
    const moved = {
      "0,0,3": 1,
      "0,1,1": 3,
      "1,0,3": 2,
      "2,0,3": 1
    };

    assert.equal(placement.paste(cell(6, 0, 0)), true);
    assert.deepEqual([session.current.kind, session.current.target], ["copy", "Draft"]);
    assert.equal(placement.lifted, null);
    assert.deepEqual(readDraft(), moved);

    const { undoCount } = session;
    assert.equal(placement.commit(), true);
    assert.equal(session.undoCount, undoCount + 1);
    assert.deepEqual(readDraft(), {
      ...moved,
      "5,0,0": 1,
      "6,0,0": 2,
      "7,0,0": 1
    });

    session.undo();
    assert.deepEqual(readDraft(), moved);
  });

  test("pasting replaces a template placement without placing it", () => {
    const { session, placement } = setup();
    session.placeHouse(0, 4, 0);
    placement.copy();

    placement.paste(cell(0, 2, 0));

    assert.equal(session.current.kind, "copy");
    assert.equal(session.layer("Ground").voxelCount, 0);
  });
});
