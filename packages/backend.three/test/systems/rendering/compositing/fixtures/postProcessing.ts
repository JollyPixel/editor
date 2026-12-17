// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { pass } from "three/tsl";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { CameraCompositor } from "../../../../../src/rendering/compositing/CameraCompositor.ts";
import type { ThreeRenderComponent } from "../../../../../src/rendering/ThreeRenderComponent.ts";

// CONSTANTS
const kSize = 32;
const kFrames = 3;

export interface ProbeOptions {
  forceWebGL: boolean;
  viewport?: Systems.RenderViewport;
  overlay?: boolean;
  direct?: boolean;
  second?: {
    viewport?: Systems.RenderViewport;
    overlay?: boolean;
  };
}

export interface ProbeResult {
  left: number[];
  right: number[];
  topRight: number[];
}

function pixelAt(
  context: CanvasRenderingContext2D,
  x: number,
  y = kSize / 2
): number[] {
  return Array.from(context.getImageData(x, y, 1, 1).data);
}

export async function probe(
  options: ProbeOptions
): Promise<ProbeResult> {
  const renderer = new THREE.WebGPURenderer({
    forceWebGL: options.forceWebGL,
    antialias: false
  });
  renderer.setSize(kSize, kSize);
  await renderer.init();
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicNodeMaterial({ color: 0xff0000 })
  );
  scene.add(plane);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 1;
  const component: ThreeRenderComponent = {
    label: "main",
    threeCamera: camera,
    depth: 0,
    overlay: false,
    viewport: options.viewport ? new Systems.Viewport(options.viewport) : null,
    postProcessing: options.direct ?
      null :
      (context) => pass(context.scene, context.camera),
    prepareRender: () => void 0
  };
  const overlay = new THREE.Scene();
  const marker = new THREE.Mesh(
    plane.geometry,
    new THREE.MeshBasicNodeMaterial({ color: 0x00ff00 })
  );
  overlay.add(marker);
  const compositor = new CameraCompositor(renderer);
  compositor.add(component);
  if (options.second) {
    const { viewport, overlay: isOverlay = false } = options.second;
    const green = new THREE.Mesh(plane.geometry, marker.material);
    green.position.set(1.9, 0, -5);
    green.layers.set(1);
    scene.add(green);
    const secondCamera = camera.clone();
    secondCamera.layers.set(1);
    compositor.add({
      label: "second",
      threeCamera: secondCamera,
      depth: 1,
      viewport: viewport ? new Systems.Viewport(viewport) : null,
      overlay: isOverlay,
      prepareRender: () => void 0
    });
  }
  const sample = document.createElement("canvas");
  sample.width = kSize;
  sample.height = kSize;
  const context = sample.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    throw new Error("The sample canvas has no 2D context.");
  }

  try {
    const rendered = Promise.withResolvers<void>();
    let remaining = kFrames;
    void renderer.setAnimationLoop(() => {
      try {
        compositor.render(
          scene,
          new Systems.CanvasDimensions(kSize, kSize),
          null,
          () => {
            if (options.overlay) {
              renderer.setViewport(kSize / 2, 0, kSize / 2, kSize);
              renderer.render(overlay, camera);
              renderer.setViewport(0, 0, kSize, kSize);
            }
          }
        );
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

    return {
      left: pixelAt(context, kSize / 4),
      right: pixelAt(context, kSize * 3 / 4, kSize * 5 / 8),
      topRight: pixelAt(context, kSize * 3 / 4, kSize / 4)
    };
  }
  finally {
    compositor.dispose();
    plane.geometry.dispose();
    plane.material.dispose();
    marker.material.dispose();
    renderer.dispose();
  }
}
