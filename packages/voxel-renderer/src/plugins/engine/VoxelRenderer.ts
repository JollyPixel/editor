// Import Third-party Dependencies
import {
  Actor,
  ActorComponent,
  type Systems
} from "@jolly-pixel/ecs";
import type {} from "@jolly-pixel/backend.three";
import * as THREE from "three";

// Import Internal Dependencies
import {
  VoxelDocument,
  type VoxelDocumentOptions
} from "../../document/VoxelDocument.ts";
import {
  VoxelView,
  type VoxelViewOptions
} from "../../view/VoxelView.ts";
import {
  regionLayout,
  type RegionLayout
} from "../../view/chunks/RegionLayout.ts";
import { OccupancyField } from "./OccupancyField.ts";

export type VoxelRendererRegions = RegionLayout | "project";

export interface VoxelRendererOptions extends VoxelViewOptions {
  /**
   * Document to draw. Given as options, or omitted, the renderer builds its
   * own document and disposes it when destroyed; a given document is left to
   * its owner.
   */
  document?: VoxelDocument | VoxelDocumentOptions;

  /**
   * Object whose world position prioritizes chunk rebuilds.
   * Sampled each update; `null` preserves `view.focus`.
   * @default null
   */
  focus?: THREE.Object3D | null;
}

export class VoxelRenderer extends ActorComponent {
  readonly document: VoxelDocument;
  readonly view: VoxelView;

  focus: THREE.Object3D | null;

  readonly fieldOutputs = {
    footprint: "Footprint",
    slice: "Height slice"
  } as const;

  #occupancy = new OccupancyField();
  #regions: VoxelRendererRegions;
  #ownsDocument: boolean;
  #focusPoint = new THREE.Vector3();

  constructor(
    actor: Actor<any>,
    options: VoxelRendererOptions = {}
  ) {
    super({
      actor,
      typeName: "VoxelRenderer"
    });

    const {
      focus = null,
      document = {},
      logger = actor.world.logger,
      requestFrame,
      ...viewOptions
    } = options;

    this.focus = focus;
    this.#ownsDocument = !(document instanceof VoxelDocument);
    this.document = document instanceof VoxelDocument ?
      document :
      new VoxelDocument({ logger, ...document });
    this.view = new VoxelView(this.document, {
      ...viewOptions,
      logger,
      requestFrame: () => {
        actor.world.invalidate();
        requestFrame?.();
      }
    });
    this.#regions = viewOptions.rendering?.regions ?? "project";
    this.#followProject();
    this.addTeardown(
      actor.world.keepAlive(
        () => this.view.pendingRebuilds > 0
      )
    );
  }

  fieldAt(
    localHeight: number,
    output = "slice"
  ): Systems.ScalarField | null {
    const layers = this.document.world.layers().filter(
      (layer) => this.view.layerVisibility.isVisible(layer)
    );
    switch (output) {
      case "footprint":
        return this.#occupancy.footprint(layers);
      case "slice":
        return this.#occupancy.slice(layers, localHeight);
      default:
        return null;
    }
  }

  get regions(): VoxelRendererRegions {
    return this.#regions;
  }

  set regions(
    value: VoxelRendererRegions
  ) {
    this.#regions = value;
    this.view.rendering.regions = value === "project" ?
      this.#projectRegions ?? "off" :
      value;
  }

  get #projectRegions(): RegionLayout | undefined {
    return regionLayout(this.context.voxelRegions);
  }

  awake(): void {
    this.actor.node.object3D.add(this.view.root);
    this.view.init();
  }

  update(
    deltaTime: number
  ): void {
    this.#sampleFocus();
    this.#followEnvironment();
    this.#followProject();
    this.view.tick(deltaTime);
  }

  #followEnvironment(): void {
    const voxel = this.actor.world.sceneManager.graph.environment?.voxel;
    if (voxel !== undefined) {
      this.view.lighting.blockLightFalloff = voxel.blockLightFalloff;
      this.view.lighting.shadowFill = voxel.shadowFill;
    }
  }

  #followProject(): void {
    const regions = this.#projectRegions;
    if (this.#regions === "project" && regions !== undefined) {
      this.view.rendering.regions = regions;
    }
  }

  #sampleFocus(): void {
    if (this.focus === null) {
      return;
    }

    this.focus.getWorldPosition(this.#focusPoint);
    this.view.root.worldToLocal(this.#focusPoint);
    this.view.focus = this.#focusPoint;
  }

  override destroy(): void {
    this.actor.node.object3D.remove(this.view.root);
    this.view.dispose();
    if (this.#ownsDocument) {
      this.document.dispose();
    }

    super.destroy();
  }
}
