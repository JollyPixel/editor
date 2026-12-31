// Import Third-party Dependencies
import type * as THREE from "three";
import { Emitter } from "@openally/emitt";
import type {
  CameraComponent,
  OrbitFlyControls
} from "@jolly-pixel/backend.three";
import type { BlockTransformJSON } from "@jolly-pixel/asset.voxel-model/client";
import { TransformControls } from "@jolly-pixel/three";

// Import Internal Dependencies
import type {
  ModelBlock,
  ModelBlocks
} from "../../../scene/blocks/index.ts";
import type { BlockSelectionStore } from "../../../state/index.ts";
import type {
  TransformLiveSync,
  TransformLock
} from "../collaboration/index.ts";
import {
  moveTool,
  nodeTool,
  pivotTool,
  resizeTool,
  type GizmoTool,
  type TransformMode
} from "./gizmoTools.ts";
import type { TransformSnapping } from "../snapping/TransformSnapping.ts";
import { TRANSFORM_MODES } from "../transformModes.ts";
import type {
  TransformTarget,
  TransformTool
} from "../TransformTool.ts";

interface GizmoFlyControls extends Pick<OrbitFlyControls, "enabled"> {
  readonly camera: Pick<CameraComponent, "threeCamera">;
}
type GizmoLock = Pick<TransformLock, "lockedBy" | "subscribe">;

export interface TransformGizmoOptions {
  flyControls: GizmoFlyControls;
  canvas: HTMLCanvasElement;
  scene: THREE.Object3D;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  lock: GizmoLock;
  live: Pick<TransformLiveSync, "publish" | "clear">;
  tool: TransformTool;
  snapping: Pick<TransformSnapping, "steps" | "subscribe">;
}

interface GizmoDrag {
  start: BlockTransformJSON;
  target: TransformTarget;
}

export type TransformGizmoEvents = {
  change: (block: ModelBlock) => void;
};

export class TransformGizmo extends Emitter<TransformGizmoEvents> {
  readonly controls: TransformControls;

  #flyControls: GizmoFlyControls;
  #blocks: ModelBlocks;
  #selection: BlockSelectionStore;
  #lock: GizmoLock;
  #live: TransformGizmoOptions["live"];
  #tools: Readonly<Record<TransformMode, GizmoTool>>;
  #heldTool: GizmoTool | null = null;
  #tool: TransformTool;
  #snapping: TransformGizmoOptions["snapping"];
  #stopLock: () => void;
  #stopSnapping: () => void;
  #enabled = true;
  #pivotBlock: ModelBlock | null = null;
  #drag: GizmoDrag | null = null;

  #onStart = (): void => {
    const block = this.#selectedBlock();
    if (block === null) {
      return;
    }

    const { target } = this.#tool;
    this.#drag = {
      start: block.transform,
      target
    };
    this.#flyControls.enabled = false;
    this.#applySnap();
    target.begin?.(block);
  };

  #applySnap = (): void => {
    const block = this.#selectedBlock();
    if (this.#drag === null || block === null) {
      return;
    }

    const tool = this.#activeTool();
    const { steps } = this.#snapping;
    this.controls.snap = steps === null ?
      {} :
      tool.snap(block, this.#tool.space, steps);
  };

  #onChange = (): void => {
    const block = this.#selectedBlock();
    if (block === null) {
      return;
    }

    if (this.#drag !== null) {
      this.#activeTool().apply(block, this.#drag.start);
      this.#live.publish(block.uuid, block.transform);
    }
    this.emit("change", block);
  };

  #onEnd = (): void => {
    const drag = this.#drag;
    this.#drag = null;
    this.#flyControls.enabled = true;

    if (drag !== null) {
      const block = this.#selectedBlock();
      if (block !== null) {
        block.roundTransform();
        drag.target.end(block);
      }
      this.#live.clear();
    }
  };

  #sync = (): void => {
    const selected = this.#selectedBlock();
    const block = selected !== null && this.#tool.target.locks(selected) ?
      null :
      selected;
    this.#syncPivotMarker(block);
    const active = !this.#enabled ||
      !this.#tool.target.writable ||
      block === null ||
      this.#lock.lockedBy(block.uuid) !== null ?
      null :
      this.#activeTool();

    for (const tool of Object.values(this.#tools)) {
      if (tool !== active) {
        tool.detach();
      }
    }
    if (active === null || block === null) {
      this.controls.enabled = false;
      this.controls.detach();

      return;
    }

    this.#hold(active);
    this.controls.orientation = active.orientation(this.#tool.space);
    this.controls.attach(active.attach(block));
    this.controls.enabled = true;
  };

  constructor(
    options: TransformGizmoOptions
  ) {
    super();
    this.#flyControls = options.flyControls;
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#lock = options.lock;
    this.#live = options.live;
    this.#tool = options.tool;
    this.#snapping = options.snapping;
    this.#stopSnapping = options.snapping.subscribe(this.#applySnap);

    this.controls = new TransformControls(
      options.flyControls.camera.threeCamera,
      options.canvas
    );
    this.#tools = {
      pos: moveTool(),
      angle: nodeTool("rotate"),
      scale: nodeTool("scale"),
      size: resizeTool(this.controls),
      pivot: pivotTool(this.controls, options.scene)
    };

    options.scene.add(this.controls.helper);
    this.controls.addEventListener("start", this.#onStart);
    this.controls.addEventListener("change", this.#onChange);
    this.controls.addEventListener("end", this.#onEnd);
    this.#selection.on("select", this.#sync);
    this.#stopLock = this.#lock.subscribe("change", this.#sync);
    this.#tool.on("change", this.#sync);
    this.#sync();
  }

  get dragging(): boolean {
    return this.#drag !== null;
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  set enabled(
    enabled: boolean
  ) {
    if (enabled === this.#enabled) {
      return;
    }

    this.#enabled = enabled;
    this.#sync();
  }

  dispose(): void {
    this.#stopSnapping();
    this.#selection.off("select", this.#sync);
    this.#stopLock();
    this.#tool.off("change", this.#sync);
    for (const tool of Object.values(this.#tools)) {
      tool.detach();
    }
    this.controls.removeEventListener("start", this.#onStart);
    this.controls.removeEventListener("change", this.#onChange);
    this.controls.removeEventListener("end", this.#onEnd);
    this.controls.helper.removeFromParent();
    this.controls.dispose();
  }

  #hold(
    tool: GizmoTool
  ): void {
    if (tool === this.#heldTool) {
      return;
    }

    if (tool.appearance !== this.#heldTool?.appearance) {
      this.controls.appearance = tool.appearance;
    }
    this.controls.mode = tool.mode;
    this.controls.extent = tool.extent;
    this.#heldTool = tool;
  }

  #selectedBlock(): ModelBlock | null {
    const uuid = this.#selection.selected;

    return uuid === null ? null : this.#blocks.get(uuid) ?? null;
  }

  #activeTool(): GizmoTool {
    return this.#tools[this.#tool.mode];
  }

  #syncPivotMarker(
    selected: ModelBlock | null
  ): void {
    const block = this.#enabled && TRANSFORM_MODES[this.#tool.mode].showsPivot ?
      selected :
      null;
    if (this.#pivotBlock !== null && this.#pivotBlock !== block) {
      this.#pivotBlock.pivotMarkerVisible = false;
    }
    if (block !== null) {
      block.pivotMarkerVisible = true;
    }
    this.#pivotBlock = block;
  }
}
