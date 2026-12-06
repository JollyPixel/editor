// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { ThreeRenderComponent } from "../ThreeRenderComponent.ts";
import type { PostProcessing } from "./PostProcessing.ts";
import {
  type CameraPipelineFactory,
  CameraPipelines
} from "./CameraPipelines.ts";
import {
  FrameTarget,
  type FrameSurface
} from "./FrameTarget.ts";

export interface CameraCompositorOptions {
  createPipeline?: CameraPipelineFactory;
  frame?: FrameSurface;
}

export class CameraCompositor {
  #renderer: THREE.WebGPURenderer;
  #pipelines: CameraPipelines;
  #frame: FrameSurface;
  #components: ThreeRenderComponent[] = [];

  constructor(
    renderer: THREE.WebGPURenderer,
    options: CameraCompositorOptions = {}
  ) {
    this.#renderer = renderer;
    this.#pipelines = new CameraPipelines(renderer, options.createPipeline);
    this.#frame = options.frame ?? new FrameTarget(renderer);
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
    const components = this.#components.sort(byDepth);
    const hasViewports = components.some(hasViewport);
    const rendersDirectly = components.length === 0 || components.some(
      (component) => (component.postProcessing ?? scenePostProcessing) === null
    );

    this.#frame.begin(rendersDirectly ? this.#renderer.samples : 0);
    try {
      if (!hasViewports) {
        this.#renderer.setViewport(0, 0, canvas.width, canvas.height);
        this.#renderer.clear();
      }

      for (const rc of components) {
        rc.prepareRender(canvas);

        if (hasViewports) {
          const { x, y, width, height } = (rc.viewport ?? Systems.Viewport.full)
            .pixels(canvas);

          this.#renderer.setViewport(x, y, width, height);
          this.#renderer.setScissor(x, y, width, height);
          this.#renderer.setScissorTest(true);
          this.#renderer.clear();
        }

        const pipeline = this.#pipelines.acquire(
          rc,
          scene,
          scenePostProcessing
        );
        if (pipeline) {
          pipeline.render();
          this.#renderer.clearDepth();
        }
        else {
          this.#renderer.render(scene, rc.threeCamera);
        }
      }
      this.#pipelines.retain(components);

      if (hasViewports) {
        this.#renderer.setScissorTest(false);
        this.#renderer.setViewport(0, 0, canvas.width, canvas.height);
      }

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
  }

  dispose(): void {
    this.#pipelines.dispose();
    this.#frame.dispose();
    this.#components.length = 0;
  }
}

function byDepth(
  left: ThreeRenderComponent,
  right: ThreeRenderComponent
): number {
  return left.depth - right.depth;
}

function hasViewport(
  component: ThreeRenderComponent
): boolean {
  return component.viewport !== null;
}
