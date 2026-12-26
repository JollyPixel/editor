// Import Node.js Dependencies
import { mock } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { ThreeRenderComponent } from "../../../src/rendering/ThreeRenderComponent.ts";
import type { PostProcessing } from "../../../src/rendering/compositing/PostProcessing.ts";

// CONSTANTS
export const LEFT_HALF: Systems.RenderViewport = { x: 0, y: 0, width: 0.5, height: 1 };
export const RIGHT_HALF: Systems.RenderViewport = { x: 0.5, y: 0, width: 0.5, height: 1 };

export interface RenderComponentStubOptions {
  depth?: number;
  viewport?: Systems.RenderViewport | null;
  postProcessing?: PostProcessing | null;
  overlay?: boolean;
}

export function createRenderComponent(
  options: RenderComponentStubOptions = {}
) {
  const { depth = 0, viewport = null, postProcessing = null, overlay = false } = options;

  return {
    label: "camera",
    threeCamera: new THREE.PerspectiveCamera() as THREE.Camera,
    depth,
    viewport: viewport === null ? null : new Systems.Viewport(viewport),
    postProcessing,
    overlay,
    prepareRender: mock.fn((_canvas: Systems.CanvasDimensions) => void 0)
  } satisfies ThreeRenderComponent;
}

export function createRendererSpy() {
  let target: THREE.RenderTarget | null = null;
  const prototype = {
    samples: 4,
    domElement: document.createElement("canvas"),
    toneMapping: THREE.NeutralToneMapping as THREE.ToneMapping,
    outputColorSpace: THREE.SRGBColorSpace as string,
    setViewport: mock.fn(),
    getViewport: (vector: THREE.Vector4) => vector.set(0, 0, 800, 600),
    setScissor: mock.fn(),
    getScissor: (vector: THREE.Vector4) => vector.set(0, 0, 800, 600),
    setScissorTest: mock.fn(),
    getScissorTest: () => false,
    setSize: mock.fn(),
    clear: mock.fn(),
    clearDepth: mock.fn(),
    getClearColor: (color: THREE.Color) => color.set(0x000000),
    getClearAlpha: () => 1,
    getClearDepth: () => 1,
    render: mock.fn(),
    dispose: mock.fn(),
    setAnimationLoop: mock.fn(),
    getDrawingBufferSize: (vector: THREE.Vector2) => vector.set(1600, 1200),
    getPixelRatio: () => 2,
    getRenderTarget: () => target,
    setRenderTarget: mock.fn((next: THREE.RenderTarget | null) => {
      target = next;
    }),
    onDeviceLost: (_info: unknown): void => undefined
  };

  return Object.create(prototype) as typeof prototype;
}
