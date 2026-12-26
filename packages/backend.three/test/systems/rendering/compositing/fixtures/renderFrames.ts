// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// CONSTANTS
export const CANVAS_SIZE = 32;
const kFrames = 3;

export async function createProbeRenderer(
  forceWebGL: boolean
): Promise<THREE.WebGPURenderer> {
  const renderer = new THREE.WebGPURenderer({
    forceWebGL,
    antialias: false
  });
  renderer.setSize(CANVAS_SIZE, CANVAS_SIZE);
  await renderer.init();
  renderer.autoClear = false;

  return renderer;
}

export async function renderFrames(
  renderer: THREE.WebGPURenderer,
  draw: () => void
): Promise<(x: number, y: number) => number[]> {
  const sample = document.createElement("canvas");
  sample.width = CANVAS_SIZE;
  sample.height = CANVAS_SIZE;
  const context = sample.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    throw new Error("The sample canvas has no 2D context.");
  }

  const rendered = Promise.withResolvers<void>();
  let remaining = kFrames;
  void renderer.setAnimationLoop(() => {
    try {
      draw();
      remaining--;
      if (remaining === 0) {
        context.drawImage(renderer.domElement, 0, 0);
        void renderer.setAnimationLoop(null);
        rendered.resolve();
      }
    }
    catch (error) {
      void renderer.setAnimationLoop(null);
      rendered.reject(error);
    }
  });
  await rendered.promise;

  return (x, y) => Array.from(context.getImageData(x, y, 1, 1).data);
}
