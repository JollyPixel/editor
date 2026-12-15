// Import Third-party Dependencies
import * as THREE from "three";
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  VOXEL_MODEL_PREFERENCES,
  type VoxelModelPreferences
} from "../../../preferences.ts";
import { combineReleases } from "../../../shared/combineReleases.ts";
import type { TransformMode } from "../gizmo/gizmoTools.ts";
import type {
  TransformTarget,
  TransformTool
} from "../TransformTool.ts";

// CONSTANTS
const kStepFields = {
  pos: "snapMove",
  angle: "snapRotate",
  size: "snapSize",
  pivot: "snapMove",
  scale: "snapScale"
} as const satisfies Record<TransformMode, keyof VoxelModelPreferences>;

export interface SnapSteps {
  to: VoxelModelPreferences["snapTo"];
  move: number;
  rotate: number;
  size: number;
  scale: number;
}

export interface TransformSnappingOptions {
  preferences: Pick<Preferences, "values" | "assign" | "watch">;
  tool: Pick<TransformTool, "target" | "subscribe">;
}

export class TransformSnapping {
  #options: TransformSnappingOptions;

  constructor(
    options: TransformSnappingOptions
  ) {
    this.#options = options;
  }

  get preferences(): TransformSnappingOptions["preferences"] {
    return this.#options.preferences;
  }

  get toggleField(): TransformTarget["snapField"] {
    return this.#options.tool.target.snapField;
  }

  get settings(): readonly (keyof VoxelModelPreferences)[] {
    const { modes } = this.#options.tool.target;

    return ["snapTo", ...new Set(modes.map((mode) => kStepFields[mode]))];
  }

  get steps(): SnapSteps | null {
    const values = this.preferences.values(VOXEL_MODEL_PREFERENCES);

    return values[this.toggleField] ?
      {
        to: values.snapTo,
        move: values.snapMove,
        rotate: THREE.MathUtils.degToRad(values.snapRotate),
        size: values.snapSize,
        scale: values.snapScale
      } :
      null;
  }

  toggle(): void {
    const field = this.toggleField;
    const values = this.preferences.values(VOXEL_MODEL_PREFERENCES);
    this.preferences.assign(VOXEL_MODEL_PREFERENCES, field, !values[field]);
  }

  subscribe(
    listener: () => void
  ): () => void {
    const { preferences, tool } = this.#options;
    let { target } = tool;

    return combineReleases([
      preferences.watch(VOXEL_MODEL_PREFERENCES, () => listener()),
      tool.subscribe("change", () => {
        if (tool.target !== target) {
          target = tool.target;
          listener();
        }
      })
    ]);
  }
}
