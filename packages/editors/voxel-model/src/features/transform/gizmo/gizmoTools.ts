// Import Third-party Dependencies
import * as THREE from "three";
import {
  TRANSFORM_DECIMALS,
  type BlockTransformJSON
} from "@jolly-pixel/asset.voxel-model/client";
import {
  COMPACT_GIZMO_APPEARANCE,
  type TransformControls,
  type TransformGizmoAppearanceOptions,
  type TransformMode as ControlsMode,
  type TransformOrientation,
  type TransformSnapOptions
} from "@jolly-pixel/three";
import { roundTo } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  BlockSide,
  ModelBlock
} from "../../../scene/blocks/index.ts";
import { RenderOrder } from "../../../scene/renderOrder.ts";
import { BlockGrid } from "../snapping/BlockGrid.ts";
import type { SnapSteps } from "../snapping/TransformSnapping.ts";

// CONSTANTS
const kMinSize = 0.01;
const kAppearance: TransformGizmoAppearanceOptions = {
  ...COMPACT_GIZMO_APPEARANCE,
  rings: {
    frontOnly: false
  },
  viewRing: false,
  renderOrder: RenderOrder.gizmo
};
const kResizeAppearance: TransformGizmoAppearanceOptions = {
  ...kAppearance,
  directions: "both",
  scaleHandle: { kind: "slab" }
};
const kPivotAppearance: TransformGizmoAppearanceOptions = {
  ...kAppearance,
  handle: { kind: "sphere" }
};

export const TRANSFORM_MODE_ORDER = ["pos", "angle", "size", "pivot", "scale"] as const;

export type TransformMode = typeof TRANSFORM_MODE_ORDER[number];
export type GizmoSpace =
  | "world"
  | "local";

export interface GizmoTool {
  readonly mode: ControlsMode;
  readonly appearance: TransformGizmoAppearanceOptions;
  readonly extent: THREE.Vector3Like | null;
  orientation(space: GizmoSpace): TransformOrientation;
  attach(block: ModelBlock): THREE.Object3D;
  detach(): void;
  snap(
    block: ModelBlock,
    space: GizmoSpace,
    steps: SnapSteps
  ): TransformSnapOptions;
  apply(block: ModelBlock, start: BlockTransformJSON): void;
}

export function moveTool(): GizmoTool {
  return {
    mode: "translate",
    appearance: kAppearance,
    extent: null,
    orientation: (space) => (space === "local" ? "parent" : "world"),
    attach: (block) => block.node,
    detach: () => undefined,
    snap(
      block,
      space,
      steps
    ) {
      return new BlockGrid(block, steps).move(space);
    },
    apply: () => undefined
  };
}

export function nodeTool(
  mode: Exclude<ControlsMode, "translate">
): GizmoTool {
  return {
    mode,
    appearance: kAppearance,
    extent: null,
    orientation: (space) => space,
    attach: (block) => block.node,
    detach: () => undefined,
    snap: (_block, _space, steps) => {
      return {
        rotate: steps.rotate,
        scale: steps.scale
      };
    },
    apply: () => undefined
  };
}

export function resizeTool(
  controls: TransformControls
): GizmoTool {
  const handle = new BlockHandle(controls, (block) => {
    handle.scale.copy(block.size);
  });

  return {
    mode: "scale",
    appearance: kResizeAppearance,
    extent: { x: 1, y: 1, z: 1 },
    orientation: (space) => space,
    attach: (block) => handle.hold(block, block.mesh),
    detach: () => handle.release(),
    snap(
      block,
      _space,
      steps
    ) {
      return new BlockGrid(block, steps).size(draggedSide(controls));
    },
    apply(block, start) {
      const { x, y, z } = handle.scale;
      block.resizeFrom(
        start,
        new THREE.Vector3(
          sizeFrom(start.size.x, x),
          sizeFrom(start.size.y, y),
          sizeFrom(start.size.z, z)
        ),
        draggedSide(controls)
      );
    }
  };
}

export function pivotTool(
  controls: TransformControls,
  scene: THREE.Object3D
): GizmoTool {
  const handle = new BlockHandle(controls, ({ node }) => {
    node.getWorldPosition(handle.position);
    node.getWorldQuaternion(handle.quaternion);
  });

  return {
    mode: "translate",
    appearance: kPivotAppearance,
    extent: null,
    orientation: (space) => space,
    attach: (block) => handle.hold(block, scene),
    detach: () => handle.release(),
    snap(
      block,
      space,
      steps
    ) {
      return new BlockGrid(block, steps).pivot(space);
    },
    apply(block, start) {
      const target = handle.getWorldPosition(new THREE.Vector3());
      block.transform = start;
      block.movePivotTo(target);
    }
  };
}

class BlockHandle extends THREE.Object3D {
  #controls: TransformControls;
  #follow: (block: ModelBlock) => void;
  #block: ModelBlock | null = null;

  constructor(
    controls: TransformControls,
    follow: (block: ModelBlock) => void
  ) {
    super();
    this.#controls = controls;
    this.#follow = follow;
  }

  hold(
    block: ModelBlock,
    parent: THREE.Object3D
  ): this {
    this.#block = block;
    if (this.parent !== parent) {
      parent.add(this);
    }
    this.updateMatrixWorld(true);

    return this;
  }

  release(): void {
    this.#block = null;
    this.removeFromParent();
  }

  override updateMatrix(): void {
    if (this.#block !== null && !this.#controls.dragging) {
      this.#follow(this.#block);
    }
    super.updateMatrix();
  }
}

function sizeFrom(
  start: number,
  size: number
): number {
  return size === start ?
    start :
    Math.max(kMinSize, roundTo(size, TRANSFORM_DECIMALS));
}

function draggedSide(
  controls: TransformControls
): BlockSide | null {
  const handle = controls.activeHandle;

  return handle?.kind === "axis" ?
    {
      axis: handle.axis,
      direction: handle.direction
    } :
    null;
}
