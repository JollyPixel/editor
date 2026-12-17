// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { ThreeRenderComponent } from "../ThreeRenderComponent.ts";
import { CameraRegion } from "./CameraRegion.ts";
import type { PostProcessing } from "./PostProcessing.ts";

export interface CameraPassFrame {
  scene: THREE.Scene;
  canvas: Systems.CanvasDimensions;
  postProcessing: PostProcessing | null;
}

export class CameraPass {
  readonly component: ThreeRenderComponent;
  readonly region: CameraRegion;

  readonly #frame: CameraPassFrame;

  constructor(
    component: ThreeRenderComponent,
    frame: CameraPassFrame
  ) {
    this.component = component;
    this.region = new CameraRegion(component.viewport, frame.canvas);
    this.#frame = frame;
  }

  get postProcessing(): PostProcessing | null {
    const { postProcessing, overlay } = this.component;

    return postProcessing ?? (overlay ? null : this.#frame.postProcessing);
  }

  get erases(): boolean {
    if (this.postProcessing !== null) {
      return true;
    }

    const { overlay, viewport } = this.component;
    const { background, backgroundNode } = this.#frame.scene;

    return !overlay &&
      (viewport !== null || background !== null || Boolean(backgroundNode));
  }
}
