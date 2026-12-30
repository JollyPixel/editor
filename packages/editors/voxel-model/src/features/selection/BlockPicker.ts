// Import Third-party Dependencies
import * as THREE from "three";
import {
  ActorComponent,
  type Actor
} from "@jolly-pixel/ecs";
import {
  type OrbitFlyControls
} from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import type { ModelBlocks } from "../../scene/blocks/index.ts";
import type { BlockSelectionStore } from "../../state/index.ts";
import type { TransformGizmo } from "../transform/gizmo/TransformGizmo.ts";

export interface BlockPickerOptions {
  flyControls: OrbitFlyControls;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  gizmo: TransformGizmo;
}

export class BlockPicker extends ActorComponent {
  #flyControls: OrbitFlyControls;
  #blocks: ModelBlocks;
  #selection: BlockSelectionStore;
  #gizmo: TransformGizmo;
  #raycaster = new THREE.Raycaster();
  #pointer = new THREE.Vector2();
  #meshes: THREE.Object3D[] = [];
  #meshesDirty = true;

  #onBlocksChanged = (): void => {
    this.#meshesDirty = true;
  };

  constructor(
    actor: Actor,
    options: BlockPickerOptions
  ) {
    super({
      actor,
      typeName: "BlockPicker"
    });
    this.#flyControls = options.flyControls;
    this.#blocks = options.blocks;
    this.#selection = options.selection;
    this.#gizmo = options.gizmo;

    this.#blocks.on("blockAdded", this.#onBlocksChanged);
    this.#blocks.on("blockRemoved", this.#onBlocksChanged);
    this.addTeardown(() => {
      this.#blocks.off("blockAdded", this.#onBlocksChanged);
      this.#blocks.off("blockRemoved", this.#onBlocksChanged);
    });
  }

  update(): void {
    if (this.#gizmo.dragging) {
      return;
    }

    const { mouse } = this.actor.world.input;
    const { x, y } = mouse.viewportPosition;
    this.#raycaster.setFromCamera(
      this.#pointer.set(x, y),
      this.#flyControls.camera.threeCamera
    );

    const hit = this.#raycaster
      .intersectObjects(this.#meshList(), false)
      .find((intersection) => intersection.object.visible);
    const hovered = hit === undefined ?
      null :
      this.#blocks.fromMesh(hit.object)?.uuid ?? null;
    this.#selection.hover(hovered);

    if (mouse.wasJustPressed("left")) {
      this.#selection.select(hovered);
    }
  }

  #meshList(): THREE.Object3D[] {
    if (this.#meshesDirty) {
      this.#meshes = [...this.#blocks.values()].map((block) => block.mesh);
      this.#meshesDirty = false;
    }

    return this.#meshes;
  }
}
