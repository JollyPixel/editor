// Import Third-party Dependencies
import * as THREE from "three";
import type { TransformSnapOptions } from "@jolly-pixel/three";

// Import Internal Dependencies
import type {
  BlockSide,
  ModelBlock
} from "../../../scene/blocks/index.ts";
import type { GizmoSpace } from "../gizmo/gizmoTools.ts";
import type { SnapSteps } from "./TransformSnapping.ts";

// CONSTANTS
const kAxes = ["x", "y", "z"] as const;
const kAlignedCosine = 1 - 1e-6;

export class BlockGrid {
  readonly #block: ModelBlock;
  readonly #steps: SnapSteps;

  constructor(
    block: ModelBlock,
    steps: SnapSteps
  ) {
    block.mesh.updateWorldMatrix(true, false);
    this.#block = block;
    this.#steps = steps;
  }

  move(
    space: GizmoSpace
  ): TransformSnapOptions {
    const { node } = this.#block;
    const { move, to } = this.#steps;
    const frame = this.#frame(space === "local" ? node.parent : null);
    const toFrame = frame.clone().invert();
    const pivot = node.getWorldPosition(new THREE.Vector3()).applyQuaternion(toFrame);
    const parent = new THREE.Vector3();
    node.parent?.getWorldPosition(parent).applyQuaternion(toFrame);

    const grid = new THREE.Vector3();
    for (const axis of kAxes) {
      const normal = this.#normal(frame, axis);
      const face = to === "faces" ? this.#lowFace(normal) : null;
      const line = this.#followsWorld(normal) ? 0 : parent[axis];
      grid[axis] = line + (face === null ? 0 : pivot[axis] - face);
    }

    return {
      translate: move,
      grid
    };
  }

  pivot(
    space: GizmoSpace
  ): TransformSnapOptions {
    const frame = this.#frame(space === "local" ? this.#block.node : null);
    const grid = new THREE.Vector3();
    for (const axis of kAxes) {
      const normal = this.#normal(frame, axis);
      grid[axis] = this.#followsWorld(normal) ? 0 : this.#lowFace(normal) ?? 0;
    }

    return {
      translate: this.#steps.move,
      grid
    };
  }

  size(
    side: BlockSide | null
  ): TransformSnapOptions {
    const { size, to } = this.#steps;
    const scale = new THREE.Vector3().setScalar(size);
    const scaleGrid = new THREE.Vector3();
    if (side === null || to !== "faces") {
      return { scale, scaleGrid };
    }

    const { axis, direction } = side;
    const { matrixWorld } = this.#block.mesh;
    const across = new THREE.Vector3().setFromMatrixColumn(matrixWorld, kAxes.indexOf(axis));
    const stretch = across.length();
    if (stretch > 0 && this.#followsWorld(across.divideScalar(stretch))) {
      const center = new THREE.Vector3().setFromMatrixPosition(matrixWorld).dot(across);
      const anchored = center - (direction * this.#block.size[axis] * stretch / 2);
      scale[axis] = size / stretch;
      scaleGrid[axis] = -direction * anchored / stretch;
    }

    return { scale, scaleGrid };
  }

  #frame(
    object: THREE.Object3D | null
  ): THREE.Quaternion {
    const frame = new THREE.Quaternion();

    return object === null ? frame : object.getWorldQuaternion(frame);
  }

  #normal(
    frame: THREE.Quaternion,
    axis: typeof kAxes[number]
  ): THREE.Vector3 {
    const normal = new THREE.Vector3();
    normal[axis] = 1;

    return normal.applyQuaternion(frame);
  }

  #followsWorld(
    normal: THREE.Vector3
  ): boolean {
    return Math.max(
      Math.abs(normal.x),
      Math.abs(normal.y),
      Math.abs(normal.z)
    ) > kAlignedCosine;
  }

  #lowFace(
    normal: THREE.Vector3
  ): number | null {
    const { mesh } = this.#block;
    const sides = kAxes.map((_, index) => new THREE.Vector3().setFromMatrixColumn(mesh.matrixWorld, index));
    const facing = sides.findIndex((side) => side.lengthSq() > 0 &&
      Math.abs(side.dot(normal)) / side.length() > kAlignedCosine);
    if (facing === -1) {
      return null;
    }

    mesh.geometry.computeBoundingBox();
    const { boundingBox } = mesh.geometry;
    if (boundingBox === null) {
      return null;
    }
    const center = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld).dot(normal);
    const reach = sides[facing].dot(normal);

    return center + Math.min(
      reach * boundingBox.min.getComponent(facing),
      reach * boundingBox.max.getComponent(facing)
    );
  }
}
