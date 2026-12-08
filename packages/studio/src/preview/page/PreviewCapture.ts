// Import Third-party Dependencies
import type { ThreeRenderer } from "@jolly-pixel/backend.three";
import {
  ReadbackPixels,
  renderToTarget
} from "@jolly-pixel/three";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PreviewFraming,
  boundsCorners
} from "./PreviewFraming.ts";

// CONSTANTS
const kFov = 35;
const kYaw = Math.PI / 4;
const kPitch = 0.5;
const kViewDirection = new THREE.Vector3().setFromSphericalCoords(
  1,
  (Math.PI / 2) - kPitch,
  kYaw
);
const kSamples = 4;
const kMinSize = 16;
const kMaxSize = 1024;
const kMinAspect = 0.5;
const kMaxAspect = 2;
const kMaxCompileRounds = 8;

export interface PreviewCaptureOptions {
  renderer: ThreeRenderer;
  scene: THREE.Scene;
}

export class PreviewCapture {
  readonly #renderer: ThreeRenderer;
  readonly #scene: THREE.Scene;
  readonly #camera = new THREE.PerspectiveCamera(kFov, 1, 0.01, 100);

  constructor(
    options: PreviewCaptureOptions
  ) {
    this.#renderer = options.renderer;
    this.#scene = options.scene;
  }

  async capture(
    object: THREE.Object3D,
    size: number
  ): Promise<Uint8Array<ArrayBuffer>> {
    const framing = new PreviewFraming(boundsCorners(object), kViewDirection);
    const camera = this.#camera;
    const [width, height] = frameSize(size, framing.aspect(camera.fov));
    const target = new THREE.RenderTarget(width, height, {
      samples: kSamples
    });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    camera.aspect = width / height;
    framing.frame(camera);
    try {
      this.#render(target);
      for (
        let round = 0;
        round < kMaxCompileRounds && this.#renderer.pendingCompiles > 0;
        round++
      ) {
        await this.#renderer.compiled();
        this.#render(target);
      }
      const pixels = await ReadbackPixels.fromRenderTarget(
        this.#renderer.source,
        target
      );

      return await encodePng(pixels.toImageData());
    }
    finally {
      target.dispose();
    }
  }

  #render(
    target: THREE.RenderTarget
  ): void {
    renderToTarget(
      this.#renderer.source,
      this.#scene,
      this.#camera,
      target
    );
  }
}

function frameSize(
  size: number,
  aspect: number
): [number, number] {
  const edge = THREE.MathUtils.clamp(Math.round(size), kMinSize, kMaxSize);
  const shape = THREE.MathUtils.clamp(aspect, kMinAspect, kMaxAspect);

  return shape >= 1 ?
    [edge, Math.round(edge / shape)] :
    [Math.round(edge * shape), edge];
}

async function encodePng(
  image: ImageData
): Promise<Uint8Array<ArrayBuffer>> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("No 2D context to encode the preview.");
  }
  context.putImageData(image, 0, 0);
  const blob = await canvas.convertToBlob({ type: "image/png" });

  return new Uint8Array(await blob.arrayBuffer());
}
