// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { GridColor } from "#src/grid/GridColor.ts";

describe("GridColor", () => {
  test("value getter returns a normalized hex string", () => {
    const gridColor = new GridColor(
      new THREE.Color("#ABCDEF")
    );

    assert.strictEqual(
      gridColor.value,
      "#abcdef"
    );
  });

  test("value setter writes a hex string or a THREE.Color into the wrapped color", () => {
    const color = new THREE.Color();
    const gridColor = new GridColor(color);

    gridColor.value = "#123456";
    assert.strictEqual(gridColor.value, "#123456");
    assert.strictEqual(color.getHexString(), "123456");

    gridColor.value = new THREE.Color("#654321");
    assert.strictEqual(gridColor.value, "#654321");
    assert.strictEqual(color.getHexString(), "654321");
  });
});
