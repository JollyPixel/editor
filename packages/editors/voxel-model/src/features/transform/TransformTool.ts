// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { ModelBlock } from "../../scene/index.ts";
import type { ModelHierarchy } from "../../model/index.ts";
import type { TransformLock } from "./collaboration/index.ts";
import {
  TRANSFORM_MODE_ORDER,
  type GizmoSpace,
  type TransformMode
} from "./gizmo/gizmoTools.ts";
import type { ModelAccessSource } from "../../access/ModelAccess.ts";

export interface TransformTarget {
  /**
   * In toolbar order.
   */
  readonly modes: readonly TransformMode[];
  readonly snapField: "snap" | "snapAnimate";
  readonly writable: boolean;
  locks(block: ModelBlock): boolean;
  begin?(block: ModelBlock): void;
  end(block: ModelBlock): void;
  commit(block: ModelBlock): void;
}

export type TransformToolEvents = {
  change: () => void;
};

export interface RestTargetOptions {
  hierarchy: Pick<ModelHierarchy, "transform" | "isLocked">;
  lock: Pick<TransformLock, "claim" | "release">;
  access: ModelAccessSource;
}

export function restTarget(
  options: RestTargetOptions
): TransformTarget {
  const { hierarchy, lock, access } = options;

  return {
    modes: TRANSFORM_MODE_ORDER,
    snapField: "snap",
    get writable() {
      return access.current.has("transforms");
    },
    locks: (block) => hierarchy.isLocked(block.uuid),
    begin: (block) => lock.claim(block.uuid),
    end(block) {
      hierarchy.transform(block.uuid, block.transform);
      lock.release();
    },
    commit(block) {
      hierarchy.transform(block.uuid, block.transform);
    }
  };
}

export class TransformTool extends Emitter<TransformToolEvents> {
  #mode: TransformMode = "pos";
  #space: GizmoSpace = "local";
  #target: TransformTarget;

  constructor(
    target: TransformTarget
  ) {
    super();
    this.#target = target;
  }

  get mode(): TransformMode {
    return this.#target.modes.includes(this.#mode) ?
      this.#mode :
      this.#target.modes[0];
  }

  set mode(
    mode: TransformMode
  ) {
    if (this.#target.modes.includes(mode) && mode !== this.mode) {
      this.#mode = mode;
      this.emit("change");
    }
  }

  get space(): GizmoSpace {
    return this.#space;
  }

  set space(
    space: GizmoSpace
  ) {
    if (space !== this.#space) {
      this.#space = space;
      this.emit("change");
    }
  }

  get target(): TransformTarget {
    return this.#target;
  }

  use(
    target: TransformTarget
  ): void {
    if (target !== this.#target) {
      this.#target = target;
      this.emit("change");
    }
  }
}
