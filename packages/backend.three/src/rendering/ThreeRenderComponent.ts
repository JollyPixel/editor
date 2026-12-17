// Import Third-party Dependencies
import type * as THREE from "three/webgpu";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { PostProcessing } from "./compositing/PostProcessing.ts";

export interface ThreeRenderComponent extends Systems.RenderComponent {
  readonly threeCamera: THREE.Camera;
  /**
   * Names the camera when the runtime logs about it.
   */
  readonly label: string;
  /**
   * Draws over the earlier cameras, without the scene background and without
   * the scene's post-processing.
   */
  readonly overlay: boolean;
  /**
   * Replaces the direct render with a `THREE.RenderPipeline`.
   * @default null
   */
  readonly postProcessing?: PostProcessing | null;
}
