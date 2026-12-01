// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  renderOutput,
  texture
} from "three/tsl";

// CONSTANTS
const kFollowedMethods = [
  "setViewport",
  "setScissor",
  "setScissorTest"
] as const;

export interface FrameSurface {
  begin(samples: number): void;
  present(): void;
  dispose(): void;
}

export class FrameTarget implements FrameSurface {
  #renderer: THREE.WebGPURenderer;
  #target = createTarget(0);
  #material = new THREE.NodeMaterial();
  #quad = new THREE.QuadMesh(this.#material);
  #size = new THREE.Vector2();
  #output: {
    toneMapping: THREE.ToneMapping;
    colorSpace: string;
    texture: THREE.Texture;
  } | null = null;

  constructor(
    renderer: THREE.WebGPURenderer
  ) {
    this.#renderer = renderer;
    this.#material.name = "FrameTarget";
    this.#material.depthTest = false;
    this.#material.depthWrite = false;
  }

  begin(
    samples: number
  ): void {
    const renderer = this.#renderer;
    if (this.#target.samples !== samples) {
      this.#target.dispose();
      this.#target = createTarget(samples);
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
    const renderer = this.#renderer;
    for (const method of kFollowedMethods) {
      Reflect.deleteProperty(renderer, method);
    }
    renderer.setRenderTarget(null);

    const { toneMapping, outputColorSpace } = renderer;
    this.#updateOutput(toneMapping, outputColorSpace);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.ColorManagement.workingColorSpace;
    try {
      this.#quad.render(renderer);
    }
    finally {
      renderer.toneMapping = toneMapping;
      renderer.outputColorSpace = outputColorSpace;
    }
  }

  dispose(): void {
    this.#target.dispose();
    this.#material.dispose();
  }

  #follow(): void {
    const renderer = this.#renderer;
    const ratio = renderer.getPixelRatio();
    const target = this.#target;

    renderer.getViewport(target.viewport).multiplyScalar(ratio);
    renderer.getScissor(target.scissor).multiplyScalar(ratio);
    target.scissorTest = renderer.getScissorTest();
  }

  #updateOutput(
    toneMapping: THREE.ToneMapping,
    colorSpace: string
  ): void {
    const output = this.#output;
    const frame = this.#target.texture;
    if (
      output?.toneMapping === toneMapping &&
      output.colorSpace === colorSpace &&
      output.texture === frame
    ) {
      return;
    }

    this.#output = {
      toneMapping,
      colorSpace,
      texture: frame
    };
    this.#material.fragmentNode = renderOutput(
      texture(frame),
      toneMapping,
      colorSpace
    );
    this.#material.needsUpdate = true;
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
