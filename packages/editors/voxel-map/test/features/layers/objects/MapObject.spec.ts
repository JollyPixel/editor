// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import type { VoxelObjectJSON } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { MapObject } from "../../../../src/features/layers/objects/MapObject.ts";
import {
  objectColorSource,
  objectSizeSource
} from "../../../../src/features/layers/objects/objectSources.ts";
import { cell } from "../../../helpers/voxels.ts";

function mapObject(
  patch: Partial<VoxelObjectJSON> = {}
): MapObject {
  return new MapObject({
    id: "obj-1",
    name: "Spawn",
    x: 2,
    y: 0,
    z: -4,
    width: 3,
    height: 5,
    visible: true,
    ...patch
  });
}

function objectPort(
  object: VoxelObjectJSON | null
) {
  const patches: Partial<VoxelObjectJSON>[] = [];

  return {
    patches,
    object: () => object,
    patch: (patch: Partial<VoxelObjectJSON>) => patches.push(patch)
  };
}

describe("MapObject", () => {
  test("creates a visible object snapped to the cell it is given, under its own id", () => {
    const { id, ...object } = MapObject.create("Spawn", cell(12.4, -0.2, -7.6));

    assert.ok(id.length > 0);
    assert.notEqual(id, MapObject.create("Spawn", cell(0, 0, 0)).id);
    assert.deepEqual(object, {
      name: "Spawn",
      visible: true,
      ...cell(12, 0, -8)
    });
  });

  test("anchors its area on the min corner, with one unit for a missing or invalid extent", () => {
    assert.deepEqual(mapObject().area, {
      position: cell(2, 0, -4),
      size: cell(3, 1, 5)
    });
    assert.deepEqual(
      mapObject({ width: undefined, height: 0 }).area.size,
      cell(1, 1, 1)
    );
  });

  test("patches an area with rounded corners and extents of one unit at least", () => {
    assert.deepEqual(MapObject.areaPatch(cell(1.6, -0.2, 4.4), cell(3.2, 1, 6.7)), {
      ...cell(2, 0, 4),
      width: 3,
      height: 7
    });

    const { width, height } = MapObject.areaPatch(cell(0, 0, 0), cell(0, 1, -2));
    assert.deepEqual([width, height], [1, 1]);
  });

  test("matches the area it already has, implicit extents included", () => {
    const patch = {
      ...cell(2, 0, -4),
      width: 3,
      height: 5
    };
    const implicit = mapObject({ width: undefined, height: undefined });

    assert.equal(mapObject().hasArea(patch), true);
    assert.equal(implicit.hasArea({ ...patch, width: 1, height: 1 }), true);
    for (const change of [{ x: 3 }, { y: 1 }, { z: 0 }, { height: 6 }]) {
      assert.equal(mapObject(change).hasArea(patch), false, JSON.stringify(change));
    }
  });

  test("prefers an explicit color over the stable one derived from its id", () => {
    const derived = mapObject().color;
    const red = mapObject({ color: "#ff0000" });

    assert.match(derived, /^#[0-9a-f]{6}$/i);
    assert.equal(mapObject().color, derived);
    assert.notEqual(mapObject({ id: "other" }).color, derived);
    assert.equal(red.color, "#ff0000");
    assert.equal(red.derivedColor, derived);
  });

  test("is locked only by an explicit flag", () => {
    assert.deepEqual(
      [undefined, false, true].map((locked) => mapObject({ locked }).locked),
      [false, false, true]
    );
  });

  test("treats only a patch of matching primitives as a noop", () => {
    const properties = { kind: "spawn" };

    for (const [patch, noop] of [
      [{ x: 2, z: -4 }, true],
      [{ color: undefined }, true],
      [{ x: 2, z: 0 }, false],
      [{ color: "#ff0000" }, false],
      [{ properties }, false],
      [{}, false]
    ] as const) {
      assert.equal(mapObject({ properties }).isNoop(patch), noop, JSON.stringify(patch));
    }
  });
});

describe("objectColorSource", () => {
  const { data, derivedColor } = mapObject();

  test("reads the color the object shows, black without an object", () => {
    for (const [object, color] of [
      [{ ...data, color: "#ff0000" }, "#ff0000"],
      [data, derivedColor],
      [null, "#000000"]
    ] as const) {
      assert.equal(objectColorSource(objectPort(object)).read(), color);
    }
  });

  test("patches a new color, clearing it for the derived one in any case", () => {
    for (const [color, value, patches] of [
      [undefined, "#00ff00", [{ color: "#00ff00" }]],
      ["#00ff00", "#00ff00", []],
      ["#ff0000", derivedColor, [{ color: undefined }]],
      ["#ff0000", derivedColor.toUpperCase(), [{ color: undefined }]]
    ] as const) {
      const port = objectPort({ ...data, color });

      objectColorSource(port).write(value, true);

      assert.deepEqual(port.patches, patches, `${color} to ${value}`);
    }
  });
});

test("objectSizeSource reads and patches the footprint on the xz plane", () => {
  const port = objectPort(mapObject().data);
  const missing = objectPort(null);

  assert.deepEqual(objectSizeSource(port).read(), { x: 3, z: 5 });
  assert.deepEqual(objectSizeSource(missing).read(), { x: 1, z: 1 });

  objectSizeSource(port).write({ x: 4, z: 2 }, true);
  objectSizeSource(missing).write({ x: 4, z: 2 }, true);
  objectColorSource(missing).write("#00ff00", true);
  assert.deepEqual(port.patches, [{ width: 4, height: 2 }]);
  assert.deepEqual(missing.patches, []);
});
