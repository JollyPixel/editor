// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  BrushFootprint,
  type BrushFootprintOptions
} from "../../../../src/features/painting/model/BrushFootprint.ts";
import { CellFace } from "../../../../src/features/painting/model/CellFace.ts";
import { cell } from "../../../helpers/voxels.ts";

function footprint(
  patch: Partial<BrushFootprintOptions> = {}
): BrushFootprint {
  return new BrushFootprint({
    position: cell(0, 0, 0),
    size: 1,
    pattern: "square",
    ...patch
  });
}

function listKeys(
  area: BrushFootprint
): string[] {
  return area.cells().map(({ x, y, z }) => `${x},${y},${z}`).sort();
}

describe("BrushFootprint cells", () => {
  test("centers X and Z on the aimed cell and stays one layer thick", () => {
    assert.deepEqual(footprint({ position: cell(4, 2, -1), size: 3 }).bounds, {
      min: cell(3, 2, -2),
      span: cell(3, 1, 3)
    });
  });

  test("a square fills its bounds, leaning towards negative X and Z when even", () => {
    assert.deepEqual(listKeys(footprint()), ["0,0,0"]);
    assert.deepEqual(
      listKeys(footprint({ size: 2 })),
      ["-1,0,-1", "-1,0,0", "0,0,-1", "0,0,0"]
    );
    assert.equal(footprint({ size: 4 }).cells().length, 16);
  });

  test("a circle matches the square up to a size of 3, then drops the corners", () => {
    for (const size of [1, 2, 3]) {
      assert.deepEqual(
        listKeys(footprint({ size, pattern: "circle" })),
        listKeys(footprint({ size }))
      );
    }

    const corners = ["-2,0,-2", "-2,0,1", "1,0,-2", "1,0,1"];
    assert.deepEqual(
      listKeys(footprint({ size: 4, pattern: "circle" })),
      listKeys(footprint({ size: 4 })).filter((key) => !corners.includes(key))
    );
  });

  test("an even circle is symmetric around its center", () => {
    const area = footprint({ size: 8, pattern: "circle" });
    const keys = new Set(listKeys(area));

    for (const { x, z } of area.cells()) {
      assert.ok(keys.has(`${-x - 1},0,${z}`));
      assert.ok(keys.has(`${x},0,${-z - 1}`));
    }
  });

  test("overlaps itself, but nothing apart on Y or Z, nor a missing footprint", () => {
    const wide = footprint({ position: cell(0, 0, 2), size: 3 });

    assert.equal(footprint().overlaps(footprint()), true);
    assert.equal(footprint().overlaps(null), false);
    assert.equal(footprint().overlaps(footprint({ position: cell(0, 1, 0) })), false);
    assert.equal(footprint().overlaps(wide), false);
    assert.equal(footprint().overlaps(wide.movedTo(cell(0, 0, 1))), true);
  });
});

describe("BrushFootprint payload", () => {
  const base = {
    position: cell(1, 2, 3),
    size: 2
  };

  test("reads a cursor, falling back on unknown fields and flooring its size", () => {
    const square = {
      ...base,
      pattern: "square"
    };
    const cases: [object, object][] = [
      [{ ...base, pattern: "circle" }, { ...base, pattern: "circle" }],
      [{ ...base, face: "-z" }, { ...square, face: "-z" }],
      [{ ...base, size: 2.7 }, square],
      [{ ...base, axis: "xyz", anchor: "top" }, square],
      [{ ...base, pattern: 3 }, square],
      [{ ...base, pattern: "rectangle" }, square],
      [{ ...base, face: "up" }, square],
      [{ ...base, face: "+w" }, square],
      [{ ...base, face: null }, square]
    ];

    for (const [payload, expected] of cases) {
      assert.deepEqual(
        BrushFootprint.parse(payload)?.toJSON(),
        expected,
        JSON.stringify(payload)
      );
    }
  });

  test("rejects anything that is not a cursor", () => {
    for (const payload of [
      null,
      undefined,
      42,
      {},
      { ...base, position: { x: 0, y: 0 } },
      { ...base, position: { x: 0, y: 0, z: "3" } },
      { ...base, size: 0 },
      { ...base, size: Number.NaN },
      { position: base.position }
    ]) {
      assert.equal(BrushFootprint.parse(payload), null, JSON.stringify(payload));
    }
  });

  test("equals its own JSON, but no footprint differing in one field", () => {
    const aimed = footprint({ face: CellFace.NegZ });

    assert.ok(aimed.equals(BrushFootprint.parse(JSON.parse(JSON.stringify(aimed)))));
    for (const patch of [
      { face: CellFace.PosY },
      { face: undefined },
      { size: 3 },
      { pattern: "circle" },
      { position: cell(0, 0, 1) }
    ] as const) {
      assert.ok(
        !aimed.equals(footprint({ face: CellFace.NegZ, ...patch })),
        JSON.stringify(patch)
      );
    }
    assert.ok(!aimed.equals(null));
  });
});
