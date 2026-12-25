// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  mirrorRotation,
  mirrorSignFromAxes,
  mirrorVector
} from "#src/scene/blocks/mirrorTransform.ts";
import type {
  ModelBlock,
  ModelBlockOptions
} from "#src/scene/blocks/ModelBlock.ts";
import { TRANSFORM_MODES } from "#src/features/transform/transformModes.ts";
import {
  assertCloseTo,
  createBlock
} from "../../fixtures/blocks.ts";

// CONSTANTS
const kDegree = Math.PI / 180;

function rotatedBlock(
  options: Partial<ModelBlockOptions>
): ModelBlock {
  const block = createBlock({
    position: new THREE.Vector3(2, 0, 0),
    rotation: new THREE.Euler(0, Math.PI / 4, Math.PI / 6),
    ...options
  });
  new THREE.Scene().add(block.node);
  block.node.updateMatrixWorld(true);

  return block;
}

function boxCenter(
  block: ModelBlock
): [number, number, number] {
  return block.mesh.getWorldPosition(new THREE.Vector3()).toArray();
}

function readVertices(
  block: ModelBlock,
  name = "position"
): number[][] {
  const attribute = block.mesh.geometry.getAttribute(name);

  return Array.from(
    { length: attribute.count },
    (_, index) => [attribute.getX(index), attribute.getY(index), attribute.getZ(index)]
  );
}

describe("ModelBlock transform", () => {
  test("composes its parent's rotation into the world one, read and written", () => {
    const parent = createBlock();
    const child = createBlock();
    parent.node.add(child.node);
    parent.worldRotation = new THREE.Euler(0, 90 * kDegree, 0);
    child.rotation = new THREE.Euler(45 * kDegree, 0, 0);
    const composed = new THREE.Quaternion()
      .setFromEuler(parent.rotation)
      .multiply(new THREE.Quaternion().setFromEuler(child.rotation));

    const { x, y, z } = new THREE.Euler().setFromQuaternion(composed);
    assertCloseTo(child.worldRotation, [x, y, z]);

    child.worldRotation = new THREE.Euler(20 * kDegree, 10 * kDegree, 0);
    assertCloseTo(child.worldRotation, [20 * kDegree, 10 * kDegree, 0]);
    assert.ok(Math.abs(child.rotation.y - (10 * kDegree)) > 1e-6);
  });

  test("round-trips every component, and hands out copies", () => {
    const source = createBlock({
      position: new THREE.Vector3(1, 2, 3),
      pivotOffset: new THREE.Vector3(0.5, 0, 0),
      size: new THREE.Vector3(2, 1, 1),
      scale: new THREE.Vector3(1, 3, 1),
      rotation: new THREE.Euler(0.1, 0.2, 0.3)
    });
    const target = createBlock();

    target.transform = source.transform;
    source.position.x = 99;
    source.scale.x = 99;
    source.rotation.x = 99;

    assert.deepEqual(target.transform, source.transform);
    assert.equal(source.position.x, 1);
    assert.equal(target.mesh.position.x, -0.5);
  });

  test("movePivot and movePivotTo leave a rotated box where it is", () => {
    const block = rotatedBlock({ pivotOffset: new THREE.Vector3(0.5, 0, 0) });
    const before = boxCenter(block);

    block.movePivot(new THREE.Vector3(0.25, -0.5, 0.1));
    assert.deepEqual(block.pivotOffset.toArray(), [0.25, -0.5, 0.1]);
    assertCloseTo(block.mesh.getWorldPosition(new THREE.Vector3()), before);

    block.movePivotTo(new THREE.Vector3(3, 1, -1));
    assertCloseTo(block.worldPosition, [3, 1, -1]);
    assertCloseTo(block.mesh.getWorldPosition(new THREE.Vector3()), before);
  });

  test("resizing keeps a centred pivot on the centre of mass, and a moved one where it is", () => {
    const shape = { type: "cone", sides: 8 } as const;
    const size = new THREE.Vector3(1, 4, 1);

    const centred = rotatedBlock({ shape, pivotOffset: new THREE.Vector3(0, -0.25, 0) });
    const before = boxCenter(centred);
    centred.resizeKeepingCentroidPivot(size);
    assert.deepEqual(centred.pivotOffset.toArray(), [0, -1, 0]);
    assertCloseTo(centred.mesh.getWorldPosition(new THREE.Vector3()), before);

    const moved = rotatedBlock({ shape, pivotOffset: new THREE.Vector3(0, 0.5, 0) });
    moved.resizeKeepingCentroidPivot(size);
    assert.deepEqual(moved.pivotOffset.toArray(), [0, 0.5, 0]);
    assert.deepEqual(moved.position.toArray(), [2, 0, 0]);
  });
});

describe("TRANSFORM_MODES", () => {
  test("read back what they write, in the parent's space or the world's", () => {
    const value = new THREE.Vector3(10, 20, 30);
    const cases = [
      ["pos", "position"],
      ["pos", "worldPosition"],
      ["angle", "rotation"],
      ["angle", "worldRotation"],
      ["size", "size"],
      ["pivot", "pivotOffset"],
      ["pivot", "worldPosition"],
      ["scale", "scale"]
    ] as const;

    for (const [mode, property] of cases) {
      const block = createBlock();
      rotatedBlock({}).node.add(block.node);
      block.node.updateWorldMatrix(true, false);
      const { read, write } = TRANSFORM_MODES[mode];
      const world = property.startsWith("world");
      const unit = mode === "angle" ? kDegree : 1;

      write(block, value, world);

      assertCloseTo(read(block, world), [10, 20, 30], `${mode} ${property}`);
      assertCloseTo(block[property], [10 * unit, 20 * unit, 30 * unit], property);
    }
  });
});

describe("ModelBlock shape", () => {
  test("a plane is one upward quad filling the size in X and Z", () => {
    const block = createBlock({
      shape: { type: "plane" },
      size: new THREE.Vector3(2, 3, 4)
    });

    assert.deepEqual(
      readVertices(block).map(([x, y, z]) => [Math.abs(x), y, Math.abs(z)]),
      Array.from({ length: 4 }, () => [1, 0, 2])
    );
    assert.deepEqual(readVertices(block, "normal"), Array.from({ length: 4 }, () => [0, 1, 0]));
    assert.equal(block.mesh.geometry.getIndex()?.count, 6);
  });

  test("a reflected round block stays reflected through a resize", () => {
    const shape = { type: "cone", sides: 5 } as const;
    const block = createBlock({ shape });
    const plain = createBlock({ shape });

    block.rebuild({ flip: { x: true, y: false, z: false } });
    block.resize(new THREE.Vector3(2, 1, 1));
    plain.resize(new THREE.Vector3(2, 1, 1));

    assert.deepEqual(readVertices(block), readVertices(plain).map(([x, y, z]) => [0 - x, y, z]));
  });

  test("restores the base UVs a texture binding overwrote", () => {
    const block = createBlock({ shape: { type: "cylinder", sides: 4 } });
    const uv = block.mesh.geometry.getAttribute("uv");
    const base = Array.from(uv.array);

    uv.setXY(0, 0.25, 0.75);
    block.restoreBaseUv();

    assert.deepEqual(Array.from(uv.array), base);
  });

  test("swaps the geometry only for a new shape, and resizes it in place with its UVs", () => {
    const block = createBlock();
    block.showSelectionGhost();
    const { geometry } = block.mesh;
    const vertices = readVertices(block);
    geometry.getAttribute("uv").setXY(0, 0.25, 0.75);

    assert.equal(block.rebuild({ shape: { type: "box" } }), false);
    block.resize(new THREE.Vector3(1, 1, 1));
    assert.deepEqual(readVertices(block), vertices);
    block.resize(new THREE.Vector3(2, 1, 1));
    assert.equal(block.mesh.geometry, geometry);
    assert.deepEqual([block.size.x, geometry.boundingBox?.max.x], [2, 1]);
    assert.deepEqual(readVertices(block, "uv")[0].slice(0, 2), [0.25, 0.75]);

    assert.equal(block.rebuild({ shape: { type: "plane" } }), true);
    assert.notEqual(block.mesh.geometry, geometry);
    assert.deepEqual(block.shape, { type: "plane" });
    assert.equal(readVertices(block).length, 4);
    assert.equal(block.mesh.geometry.boundingBox?.max.x, 1);
  });
});

describe("mirrorTransform", () => {
  function footprint(
    corner: (vector: THREE.Vector3) => THREE.Vector3
  ): string[] {
    const { geometry } = createBlock().mesh;
    const position = geometry.getAttribute("position");

    return Array.from({ length: position.count }, (_, index) => {
      const { x, y, z } = corner(new THREE.Vector3().fromBufferAttribute(position, index));

      return [x, y, z].map((value) => (value + 10).toFixed(4)).join();
    }).sort();
  }

  test("turns a box onto the footprint of its world-axis reflection", () => {
    const cases = [
      [{ x: true, y: false, z: false }, new THREE.Euler(0, Math.PI / 2, 0.3)],
      [{ x: true, y: true, z: false }, new THREE.Euler(0.4, -0.6, 0.2)]
    ] as const;
    for (const [axes, rotation] of cases) {
      const sign = mirrorSignFromAxes(axes);
      const mirrored = mirrorRotation(rotation, sign);

      assert.deepEqual(
        new Set(footprint((corner) => corner.applyEuler(mirrored))),
        new Set(footprint((corner) => corner.applyEuler(rotation).multiply(sign))),
        JSON.stringify(axes)
      );
    }
  });

  test("negates only the selected axes of a vector", () => {
    const sign = mirrorSignFromAxes({ x: true, y: false, z: true });

    assert.deepEqual(mirrorVector(new THREE.Vector3(2, 3, 4), sign).toArray(), [-2, 3, -4]);
  });
});
