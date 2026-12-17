// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { ThreeRenderComponent } from "../ThreeRenderComponent.ts";
import type { PostProcessing } from "./PostProcessing.ts";
import {
  CameraCovers,
  type CoveredCamera
} from "./CameraCovers.ts";
import { CameraPass } from "./CameraPass.ts";
import {
  type CameraPipelineFactory,
  CameraPipelines
} from "./CameraPipelines.ts";
import { CameraRegion } from "./CameraRegion.ts";
import {
  FrameTarget,
  type FrameSurface
} from "./FrameTarget.ts";
import {
  RegionClear,
  type RegionEraser
} from "./RegionClear.ts";

export interface CameraCompositorOptions {
  createPipeline?: CameraPipelineFactory;
  frame?: FrameSurface;
  regionClear?: RegionEraser;
  onCovered?: (covered: CoveredCamera) => void;
}

export class CameraCompositor {
  #renderer: THREE.WebGPURenderer;
  #pipelines: CameraPipelines;
  #frame: FrameSurface;
  #regionClear: RegionEraser;
  #components: ThreeRenderComponent[] = [];
  #covers: CameraCovers;

  constructor(
    renderer: THREE.WebGPURenderer,
    options: CameraCompositorOptions = {}
  ) {
    this.#renderer = renderer;
    this.#pipelines = new CameraPipelines(renderer, options.createPipeline);
    this.#frame = options.frame ?? new FrameTarget(renderer);
    this.#regionClear = options.regionClear ?? new RegionClear(renderer);
    this.#covers = new CameraCovers(options.onCovered ?? (() => void 0));
  }

  get components(): readonly ThreeRenderComponent[] {
    return this.#components;
  }

  add(
    component: ThreeRenderComponent
  ): void {
    if (!this.#components.includes(component)) {
      this.#components.push(component);
    }
  }

  remove(
    component: ThreeRenderComponent
  ): void {
    const index = this.#components.indexOf(component);
    if (index !== -1) {
      this.#components.splice(index, 1);
    }
  }

  render(
    scene: THREE.Scene,
    canvas: Systems.CanvasDimensions,
    scenePostProcessing: PostProcessing | null,
    overlays: () => void = () => void 0,
    presents: () => boolean = () => true
  ): void {
    const frame = {
      scene,
      canvas,
      postProcessing: scenePostProcessing
    };
    const passes = this.#components
      .sort((left, right) => left.depth - right.depth)
      .map((component) => new CameraPass(component, frame));
    const covers = this.#covers.find(passes);
    const rendersDirectly = passes.length === 0 || passes.some(
      (pass) => !covers.has(pass) && pass.postProcessing === null
    );
    const fullscreen = new CameraRegion(null, canvas);

    this.#frame.begin(rendersDirectly ? this.#renderer.samples : 0);
    try {
      fullscreen.applyTo(this.#renderer);
      this.#renderer.clear();

      let depthCleared = true;
      for (const pass of passes) {
        const { component } = pass;
        component.prepareRender(canvas);
        if (covers.has(pass)) {
          continue;
        }

        pass.region.applyTo(this.#renderer);
        const pipeline = this.#pipelines.acquire(
          component,
          scene,
          pass.postProcessing
        );
        if (!depthCleared && (pipeline || component.overlay)) {
          this.#renderer.clearDepth();
        }

        if (pipeline) {
          pipeline.render();
          this.#renderer.clearDepth();
        }
        else if (component.overlay) {
          this.#renderWithoutBackground(scene, component.threeCamera);
        }
        else if (component.viewport === null) {
          this.#renderer.render(scene, component.threeCamera);
        }
        else {
          this.#renderRegion(scene, component.threeCamera);
        }
        depthCleared = pipeline !== null;
      }
      this.#pipelines.retain(this.#components);
      fullscreen.applyTo(this.#renderer);

      overlays();
    }
    finally {
      if (presents()) {
        this.#frame.present();
      }
      else {
        this.#frame.discard();
      }
    }
    this.#covers.report(passes, covers);
  }

  dispose(): void {
    this.#pipelines.dispose();
    this.#frame.dispose();
    this.#regionClear.dispose();
    this.#components.length = 0;
  }

  #renderRegion(
    scene: THREE.Scene,
    camera: THREE.Camera
  ): void {
    const { background, backgroundNode } = scene;
    if (background instanceof THREE.Color && !backgroundNode) {
      this.#regionClear.draw(background);
      this.#renderWithoutBackground(scene, camera);
    }
    else {
      this.#regionClear.draw(null);
      this.#renderer.render(scene, camera);
    }
  }

  #renderWithoutBackground(
    scene: THREE.Scene,
    camera: THREE.Camera
  ): void {
    const { background, backgroundNode } = scene;
    scene.background = null;
    scene.backgroundNode = null;
    try {
      this.#renderer.render(scene, camera);
    }
    finally {
      scene.background = background;
      scene.backgroundNode = backgroundNode;
    }
  }
}
