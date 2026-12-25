// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { Grants } from "@jolly-pixel/network/client";
import { VoxelTransform } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  MAP_CAPABILITY_TABLE,
  type MapCapability
} from "../../../src/access/MapAccess.ts";
import {
  LOWER_CORNER,
  PlacementSession
} from "../../helpers/placement/PlacementSession.ts";
import {
  cell,
  fillLayer,
  packedCells,
  readCells,
  readPacked
} from "../../helpers/voxels.ts";

describe("MapPlacement session", () => {
  test("announces moves to a new cell and turns, but nothing that leaves it in place", () => {
    const session = new PlacementSession();
    const { placement, changes, world } = session;

    placement.move(cell(1, 1, 1));
    placement.turn({ rotation: 1 });
    assert.equal(changes.length, 0);

    session.placeHouse(4, 0, -2);
    placement.move({ x: 4.2, y: 0, z: -2 });
    placement.turn({ rotation: 4 });
    fillLayer(world, "Ground", { "5,0,5": 1 });
    assert.equal(changes.length, 0);

    placement.move(cell(6, 1, -2));
    placement.turn({ rotation: 1 });
    assert.deepEqual(
      changes.map((current) => current?.placement.position),
      [cell(6, 1, -2), cell(6, 1, -2)]
    );
  });

  test("composes turns, mirrors in place and keeps turning around the pivot", () => {
    const session = new PlacementSession();
    const { placement } = session;
    session.placeHouse();

    placement.turn({ rotation: 1 });
    placement.turn({ rotation: 1 });
    const { bounds } = session.current;
    for (const transform of [{ flipX: true }, { flipZ: true }, { flipY: true }]) {
      placement.turn(transform);
      assert.deepEqual(session.current.bounds, bounds);
    }
    const { transform, position } = session.current.placement;
    assert.ok(transform.equals(new VoxelTransform({ rotation: 0, flipY: true })));

    placement.turn({ rotation: 1 });
    assert.deepEqual(session.current.placement.position, position);
  });

  test("moves the placed bounds onto a cell", () => {
    const session = new PlacementSession();
    session.placeHouse();

    session.placement.moveBoundsTo(cell(10, 2, -4));

    assert.deepEqual(session.current.bounds.min, cell(10, 2, -4));
  });

  test("ends once, on cancel or when its template is removed", () => {
    for (const end of ["cancel", "remove"]) {
      const session = new PlacementSession();
      const { placement, changes } = session;
      session.placeHouse();

      if (end === "cancel") {
        assert.equal(placement.cancel(), true);
      }
      else {
        session.world.templates.remove(session.template.id);
      }

      assert.equal(placement.cancel(), false, end);
      assert.equal(placement.placing, false, end);
      assert.deepEqual(changes, [null], end);
    }
  });

  test("follows a renamed template and the selected voxel layer", () => {
    const session = new PlacementSession();
    session.placeHouse();

    session.world.templates.update(session.template.id, { name: "Hut" });
    session.map.selection.selectVoxelLayer("Draft");

    assert.deepEqual(
      session.changes.map((current) => current?.caption),
      ["Hut → Ground", "Hut → Draft"]
    );
  });
});

describe("MapPlacement access", () => {
  test("starts no session that writes what the role can only view", () => {
    const session = new PlacementSession();
    const { placement } = session;
    session.map.access.current = MAP_CAPABILITY_TABLE.none;

    assert.equal(session.placeHouse(), false);
    assert.equal(placement.transformLayer("Draft"), false);
    assert.equal(placement.liftRegion("Draft", LOWER_CORNER), false);
    assert.equal(placement.placing, false);
    assert.equal(session.layer("Draft").voxelCount, 4);
  });

  test("keeps an open placement uncommitted once the role loses voxel writes", () => {
    const session = new PlacementSession();
    const { placement } = session;
    session.placeHouse(10, 0, 10);

    session.map.access.current = new Grants<MapCapability>(["layers"]);

    assert.equal(placement.commit(), false);
    assert.equal(placement.placing, true);
    assert.equal(session.layer("Ground").voxelCount, 0);
    assert.equal(placement.transformLayer("Draft"), true);
  });
});

describe("MapPlacement templates", () => {
  test("stamps a turned template into the last voxel layer as one undo step", () => {
    const session = new PlacementSession();
    const { placement, template, world } = session;
    session.placeHouse(10, 3, 10);
    placement.turn({ rotation: 1 });

    assert.equal(session.current.target, "Ground");
    assert.equal(placement.commit(), true);

    assert.equal(placement.current, null);
    assert.deepEqual(
      readPacked(world, "Ground"),
      packedCells(template.placedVoxels(cell(10, 3, 10), new VoxelTransform({ rotation: 1 })))
    );

    session.undo();
    assert.deepEqual(readCells(world, "Ground"), {});
  });

  test("keeps a placement without a target layer, and refuses an unknown template", () => {
    const session = new PlacementSession();
    const { placement, world } = session;
    assert.equal(placement.placeTemplate("missing", cell(0, 0, 0)), false);
    assert.equal(placement.placing, false);

    session.placeHouse();
    world.removeLayer("Draft");
    world.removeLayer("Ground");

    assert.equal(session.current.target, null);
    assert.equal(placement.commit(), false);
    assert.equal(placement.placing, true);
  });
});

describe("MapPlacement layers", () => {
  test("frames the layer content and conceals the layer until the session ends", () => {
    const session = new PlacementSession();
    const { concealed, placement, world } = session;

    assert.equal(placement.transformLayer("Draft"), true);
    assert.equal(session.current.target, "Draft");
    assert.equal(placement.transforming("Draft"), true);
    assert.equal(placement.transforming("Ground"), false);
    assert.deepEqual(concealed, ["Draft"]);
    assert.deepEqual(session.current.bounds, {
      min: cell(0, 0, 0),
      size: cell(3, 2, 2)
    });

    placement.cancel();
    assert.deepEqual(concealed, []);

    placement.transformLayer("Draft");
    world.removeLayer("Draft");
    assert.equal(placement.current, null);
    assert.deepEqual(concealed, []);
  });

  test("refuses an empty or unknown layer", () => {
    const { placement } = new PlacementSession();

    assert.equal(placement.transformLayer("Ground"), false);
    assert.equal(placement.transformLayer("Missing"), false);
    assert.equal(placement.placing, false);
  });

  test("lands a moved and turned layer exactly where the marquee shows it", () => {
    const session = new PlacementSession();
    const { placement, world } = session;
    for (const transform of [
      { rotation: 1 },
      { rotation: 3 },
      { flipX: true },
      { rotation: 2, flipZ: true },
      {}
    ]) {
      placement.transformLayer("Draft");
      placement.turn(transform);
      const { x, y, z } = session.current.placement.position;
      placement.move(cell(x + 5, y + 1, z - 2));
      const { template, placement: moved } = session.current;
      const expected = packedCells(template.placedVoxels(moved.position, moved.transform));

      assert.equal(placement.commit(), true);
      assert.equal(placement.current, null);
      assert.deepEqual(readPacked(world, "Draft"), expected, JSON.stringify(transform));
    }
  });

  test("an unmoved, untransformed commit leaves the layer as it was", () => {
    const session = new PlacementSession();
    const before = readPacked(session.world, "Draft");
    const position = { ...session.layer("Draft").position };

    session.placement.transformLayer("Draft");
    session.placement.commit();

    assert.deepEqual(readPacked(session.world, "Draft"), before);
    assert.deepEqual(session.layer("Draft").position, position);
  });

  test("disposing releases the concealed layer and stops listening", () => {
    const { world, concealed, placement, changes } = new PlacementSession();
    placement.transformLayer("Draft");
    changes.length = 0;

    placement.dispose();
    world.removeLayer("Draft");

    assert.deepEqual(concealed, []);
    assert.deepEqual(changes, []);
  });
});
