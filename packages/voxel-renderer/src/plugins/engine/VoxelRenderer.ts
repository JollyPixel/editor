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
import type { RegionLayout } from "../../view/chunks/RegionLayout.ts";
import { OccupancyField } from "./OccupancyField.ts";
import { ProjectVoxelOptions } from "./ProjectVoxelOptions.ts";

declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    VoxelRenderer: VoxelRenderer;
  }
}

export type VoxelRendererRegions = RegionLayout | "project";
export type VoxelRendererFaceLimit = number | "project";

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
  #singleDrawMaxFaces: VoxelRendererFaceLimit;
  #project = ProjectVoxelOptions.DEFAULT;
  #projectSource: unknown;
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
    this.#singleDrawMaxFaces = viewOptions.rendering?.singleDrawMaxFaces ??
      "project";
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
    this.#applyRendering();
  }

  get singleDrawMaxFaces(): VoxelRendererFaceLimit {
    return this.#singleDrawMaxFaces;
  }

  set singleDrawMaxFaces(
    value: VoxelRendererFaceLimit
  ) {
    this.#singleDrawMaxFaces = value;
    this.#applyRendering();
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
    const { runtimeOptions } = this.context;
    if (runtimeOptions !== this.#projectSource) {
      this.#projectSource = runtimeOptions;
      this.#project = new ProjectVoxelOptions(runtimeOptions);
      this.#applyRendering();
    }
  }

  #applyRendering(): void {
    const { rendering } = this.view;
    const project = this.#project;

    rendering.regions = this.#regions === "project" ?
      project.regions :
      this.#regions;
    rendering.singleDrawMaxFaces = this.#singleDrawMaxFaces === "project" ?
      project.singleDrawMaxFaces :
      this.#singleDrawMaxFaces;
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
