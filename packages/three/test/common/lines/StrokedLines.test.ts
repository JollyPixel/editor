// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  StrokedLines,
  polylineSegments
} from "#src/index.ts";
import { watchDisposal } from "../../fixtures/disposal.ts";

// CONSTANTS
const kSquare = [
  { x: 0, y: 0, z: 0 },
  { x: 2, y: 0, z: 0 },
  { x: 2, y: 0, z: 4 }
];

function createLines(): StrokedLines {
  return new StrokedLines({
    strokes: [
      { color: "#000000", width: 4 },
      { color: "#ff0000", width: 2, depth: "always" }
    ],
    renderOrder: 10
  });
}

function drawnMeshes(
  lines: StrokedLines
): number {
  let count = 0;
  lines.traverseVisible((child) => {
    count += child instanceof THREE.Mesh ? 1 : 0;
  });

  return count;
}

describe("strokes", () => {
  test("stack from back to front without alpha to coverage", () => {
    const { strokes } = createLines();

    assert.deepEqual(strokes.map(({ renderOrder }) => renderOrder), [10, 11]);
    assert.deepEqual(strokes.map(({ material }) => material.linewidth), [4, 2]);
    assert.deepEqual(strokes.map(({ material }) => material.alphaToCoverage), [false, false]);
    assert.deepEqual(strokes.map(({ material }) => material.depthTest), [true, false]);
  });
});

describe("drawSegments", () => {
  test("draws nothing before its first segments or once emptied, then draws again", () => {
    const lines = createLines();
    assert.strictEqual(drawnMeshes(lines), 0);

    lines.drawSegments([0, 0, 0, 1, 0, 0]);
    assert.strictEqual(drawnMeshes(lines), 2);

    lines.drawSegments([]);
    assert.strictEqual(lines.strokes[0].geometry.instanceCount, 0);

    lines.drawSegments([0, 0, 0, 1, 0, 0]);
    assert.strictEqual(lines.strokes[0].geometry.instanceCount, 1);
    assert.strictEqual(drawnMeshes(lines), 2);
  });

  test("keeps a stroke hidden by its owner hidden", () => {
    const lines = createLines();
    lines.strokes[0].visible = false;

    lines.drawSegments([0, 0, 0, 1, 0, 0]);

    assert.strictEqual(drawnMeshes(lines), 1);
  });

  test("reuses its geometry for fewer segments and bounds only those", () => {
    const lines = createLines();
    lines.drawSegments(polylineSegments(kSquare));
    const [{ geometry }] = lines.strokes;

    lines.drawSegments([0, 0, 0, 1, 0, 0]);

    assert.strictEqual(lines.strokes[1].geometry, geometry);
    assert.strictEqual(geometry.instanceCount, 1);
    assert.deepEqual(geometry.boundingBox?.max.toArray(), [1, 0, 0]);
  });

  test("replaces and releases the geometry it outgrows", () => {
    const lines = createLines();
    lines.drawSegments([0, 0, 0, 1, 0, 0]);
    const disposals = watchDisposal(lines.strokes[0].geometry);

    lines.drawSegments(polylineSegments(kSquare));

    assert.deepEqual(disposals, [1]);
    assert.strictEqual(lines.strokes[0].geometry.instanceCount, 2);
    assert.strictEqual(lines.strokes[1].geometry, lines.strokes[0].geometry);
  });
});

describe("polylineSegments", () => {
  test("pairs consecutive points, and joins the ends when closed", () => {
    assert.deepEqual(polylineSegments(kSquare), [
      0, 0, 0, 2, 0, 0,
      2, 0, 0, 2, 0, 4
    ]);
    assert.deepEqual(
      polylineSegments(kSquare, { closed: true }).slice(-6),
      [2, 0, 4, 0, 0, 0]
    );
    assert.deepEqual(polylineSegments([], { closed: true }), []);
  });
});
