// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  BlockTransform,
  type BlockTransformJSON
} from "@jolly-pixel/asset.voxel-model/client";
import type { BlockMesh } from "@jolly-pixel/asset.voxel-model/runtime";

// Import Internal Dependencies
import {
  ModelBlock,
  type ModelBlockOptions
} from "#src/scene/blocks/ModelBlock.ts";
import { FlatShading } from "#src/scene/blocks/FlatShading.ts";

export function createBlock(
  options: Partial<ModelBlockOptions> = {}
): ModelBlock {
  return new ModelBlock({ flatShading: new FlatShading(), ...options });
}

export function at(
  x: number,
  y = 0,
  z = 0
): BlockTransformJSON {
  return BlockTransform.create({
    position: { x, y, z }
  });
}

export function pivotMarker(
  block: ModelBlock
): THREE.Sprite {
  const marker = block.node.children.find((child) => child.name === "pivot_visual");
  assert.ok(marker instanceof THREE.Sprite);

  return marker;
}

export function selectionGhost(
  block: ModelBlock
): BlockMesh | undefined {
  return block.mesh.children.find(
    (child): child is BlockMesh => child.name === "selection-texture-ghost"
  );
}

export function assertCloseTo(
  { x, y, z }: THREE.Vector3Like,
  expected: readonly [number, number, number],
  message = ""
): void {
  [x, y, z].forEach((value, index) => {
    assert.ok(
      Math.abs(value - expected[index]) < 1e-6,
      `${message} axis ${index}: ${value} is not ${expected[index]}`
    );
  });
}
