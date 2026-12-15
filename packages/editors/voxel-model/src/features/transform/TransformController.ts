// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";
import * as THREE from "three";
import { SubscriptionController } from "@jolly-pixel/ui";
import type { ShortcutLabels } from "@jolly-pixel/controls";
import { TRANSFORM_DECIMALS } from "@jolly-pixel/asset.voxel-model/client";
import { roundTo } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  ModelBlock,
  ModelBlocks
} from "../../scene/index.ts";
import type { BlockSelectionStore } from "../../state/index.ts";
import type {
  GizmoSpace,
  TransformGizmo,
  TransformLock,
  TransformMode
} from "./index.ts";
import type { TransformTool } from "./TransformTool.ts";
import { TRANSFORM_MODES } from "./transformModes.ts";
import type { ModelAction } from "../../keybindings/modelActions.ts";

export interface TransformEditing {
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  gizmo: TransformGizmo;
  lock: TransformLock;
  tool: TransformTool;
  shortcuts: Pick<ShortcutLabels<ModelAction>, "label" | "subscribe">;
}

export class TransformController {
  #host: ReactiveControllerHost;
  #connection: SubscriptionController<TransformEditing>;
  #selected: ModelBlock | null = null;
  #axisValues: THREE.Vector3Like = {
    x: 0,
    y: 0,
    z: 0
  };

  #onSelect = (
    uuid: string | null
  ): void => {
    this.#selected = uuid === null ? null : this.#editing?.blocks.get(uuid) ?? null;
    this.#refresh();
  };

  #onTransformApplied = (
    uuid: string
  ): void => {
    if (uuid === this.#selected?.uuid) {
      this.#refresh();
    }
  };

  #onGizmoChange = (
    block: ModelBlock
  ): void => {
    if (block === this.#selected) {
      this.#refresh();
    }
  };

  #refresh = (): void => {
    this.#syncAxisValues();
    this.#host.requestUpdate();
  };

  constructor(
    host: ReactiveControllerHost
  ) {
    this.#host = host;
    this.#connection = new SubscriptionController(
      host,
      (editing) => this.#subscribeTo(editing)
    );
  }

  get #editing(): TransformEditing | null {
    return this.#connection.current;
  }

  get modes(): readonly TransformMode[] {
    return this.#editing?.tool.target.modes ?? [];
  }

  get mode(): TransformMode {
    return this.#editing?.tool.mode ?? "pos";
  }

  set mode(
    mode: TransformMode
  ) {
    if (this.#editing !== null) {
      this.#editing.tool.mode = mode;
    }
  }

  modeTitle(
    mode: TransformMode
  ): string {
    const { label } = TRANSFORM_MODES[mode];

    return this.#editing?.shortcuts.label(label, `transform.${mode}`) ?? label;
  }

  get space(): GizmoSpace {
    return this.#editing?.tool.space ?? "local";
  }

  set space(
    space: GizmoSpace
  ) {
    if (this.#editing !== null) {
      this.#editing.tool.space = space;
    }
  }

  get axisValues(): THREE.Vector3Like {
    return this.#axisValues;
  }

  set axisValues(
    value: THREE.Vector3Like
  ) {
    this.#axisValues = value;
    this.#applyAxisValues();
    this.#host.requestUpdate();
  }

  get selected(): boolean {
    return this.#selected !== null;
  }

  get disabled(): boolean {
    return this.#selected === null ||
      this.#editing?.tool.target.writable !== true ||
      (this.#editing.lock.lockedBy(this.#selected.uuid) ?? null) !== null;
  }

  attach(
    editing: TransformEditing
  ): void {
    this.#connection.attach(editing);
    this.#onSelect(editing.selection.selected);
  }

  #subscribeTo(
    editing: TransformEditing
  ): Array<() => void> {
    const {
      blocks,
      selection,
      gizmo,
      lock,
      tool,
      shortcuts
    } = editing;

    return [
      selection.subscribe("select", this.#onSelect),
      blocks.subscribe("transformApplied", this.#onTransformApplied),
      gizmo.subscribe("change", this.#onGizmoChange),
      tool.subscribe("change", this.#refresh),
      lock.subscribe("change", this.#refresh),
      shortcuts.subscribe(() => this.#host.requestUpdate())
    ];
  }

  #syncAxisValues(): void {
    if (this.#selected !== null) {
      const value = TRANSFORM_MODES[this.mode].read(this.#selected, this.space === "world");
      this.#axisValues = {
        x: roundTo(value.x, TRANSFORM_DECIMALS),
        y: roundTo(value.y, TRANSFORM_DECIMALS),
        z: roundTo(value.z, TRANSFORM_DECIMALS)
      };
    }
  }

  #applyAxisValues(): void {
    const block = this.#selected;
    const editing = this.#editing;
    if (
      block === null ||
      editing === null ||
      !editing.tool.target.writable ||
      editing.lock.lockedBy(block.uuid) !== null
    ) {
      return;
    }

    const { x, y, z } = this.#axisValues;
    TRANSFORM_MODES[this.mode].write(
      block,
      new THREE.Vector3(x, y, z),
      this.space === "world"
    );

    editing.tool.target.commit(block);
  }
}
