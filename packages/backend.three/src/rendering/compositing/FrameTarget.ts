// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { FrameOutput } from "./FrameOutput.ts";

// CONSTANTS
const kFollowedMethods = [
  "setViewport",
  "setScissor",
  "setScissorTest"
] as const;

export interface FrameSurface {
  begin(samples: number): void;
  present(): void;
  discard(): void;
  dispose(): void;
}

export class FrameTarget implements FrameSurface {
  #renderer: THREE.WebGPURenderer;
  #target = createTarget(0);
  #output: FrameOutput;
  #size = new THREE.Vector2();

  constructor(
    renderer: THREE.WebGPURenderer,
    onOutputReady: () => void = () => void 0
  ) {
    this.#renderer = renderer;
    this.#output = new FrameOutput(renderer, this.#target.texture, onOutputReady);
  }

  begin(
    samples: number
  ): void {
    const renderer = this.#renderer;
    if (this.#target.samples !== samples) {
      this.#target.dispose();
      this.#target = createTarget(samples);
      this.#output.retarget(this.#target.texture);
    }
    renderer.getDrawingBufferSize(this.#size);
    this.#target.setSize(this.#size.x, this.#size.y);

    renderer.setRenderTarget(this.#target);
    this.#follow();
    for (const method of kFollowedMethods) {
      const original = renderer[method] as (...params: unknown[]) => unknown;
      Reflect.set(renderer, method, (...params: unknown[]) => {
        const result = original.apply(renderer, params);
        this.#follow();

        return result;
      });
    }
  }

  present(): void {
    this.discard();

    const renderer = this.#renderer;
    const { toneMapping, outputColorSpace } = renderer;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.ColorManagement.workingColorSpace;
    try {
      this.#output.draw(toneMapping, outputColorSpace);
    }
    finally {
      renderer.toneMapping = toneMapping;
      renderer.outputColorSpace = outputColorSpace;
    }
  }

  discard(): void {
    const renderer = this.#renderer;
    for (const method of kFollowedMethods) {
      Reflect.deleteProperty(renderer, method);
    }
    renderer.setRenderTarget(null);
  }

  dispose(): void {
    this.#target.dispose();
    this.#output.dispose();
  }

  #follow(): void {
    const renderer = this.#renderer;
    const ratio = renderer.getPixelRatio();
    const target = this.#target;

    renderer.getViewport(target.viewport).multiplyScalar(ratio);
    renderer.getScissor(target.scissor).multiplyScalar(ratio);
    target.scissorTest = renderer.getScissorTest();
  }
}

function createTarget(
  samples: number
): THREE.RenderTarget {
  return new THREE.RenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    samples
  });
}
