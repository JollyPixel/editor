// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Grid } from "#src/index.ts";

describe("accessors", () => {
  const kNumericProperties = [
    "cellSize",
    "sectionSize",
    "cellThickness",
    "sectionThickness",
    "crossSize",
    "hideCellOnSectionFadeWidth",
    "fadeDistance",
    "fadeStrength",
    "axisThickness",
    "offset"
  ] as const;

  for (const property of kNumericProperties) {
    test(`setting "${property}" round-trips through its getter`, () => {
      const grid = new Grid();
      grid[property] = 42;

      assert.strictEqual(grid[property], 42);
    });
  }

  test("boolean properties round-trip true/false", () => {
    const grid = new Grid();

    for (const property of ["showAxes", "showSection", "hideCellOnSection"] as const) {
      for (const value of [false, true, false]) {
        grid[property] = value;
        assert.strictEqual(grid[property], value, property);
      }
    }
  });

  test("rebuilds its material only when a boolean property changes", () => {
    for (const property of ["showAxes", "showSection", "hideCellOnSection"] as const) {
      const grid = new Grid();
      const { material } = grid;
      assert.ok(!Array.isArray(material));
      const { version } = material;

      const current = grid[property];
      grid[property] = current;
      assert.strictEqual(material.version, version, property);

      grid[property] = !grid[property];
      assert.strictEqual(material.version, version + 1, property);
    }
  });

  test("enabled and visible mirror each other", () => {
    const grid = new Grid();

    grid.enabled = false;
    assert.strictEqual(grid.enabled, false);
    assert.strictEqual(grid.visible, false);

    grid.enabled = true;
    assert.ok(grid.enabled);
    assert.ok(grid.visible);

    grid.visible = false;
    assert.strictEqual(grid.enabled, false);
  });
});

describe("dispose", () => {
  test("disposes the geometry and material", () => {
    const grid = new Grid();
    let geometryDisposed = false;
    let materialDisposed = false;
    grid.geometry.dispose = () => {
      geometryDisposed = true;
    };
    const { material } = grid;
    assert.ok(!Array.isArray(material));
    material.dispose = () => {
      materialDisposed = true;
    };

    grid.dispose();

    assert.ok(geometryDisposed);
    assert.ok(materialDisposed);
  });

  test("disposes every material when Grid.material is an array", () => {
    const grid = new Grid();
    let firstDisposed = false;
    let secondDisposed = false;
    const { material } = grid;
    assert.ok(!Array.isArray(material));
    grid.material = [
      Object.assign(material, {
        dispose: () => {
          firstDisposed = true;
        }
      }),
      Object.assign(material.clone(), {
        dispose: () => {
          secondDisposed = true;
        }
      })
    ];

    grid.dispose();

    assert.ok(firstDisposed);
    assert.ok(secondDisposed);
  });
});
