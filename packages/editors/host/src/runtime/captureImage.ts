// Import Third-party Dependencies
import type { ThreeRenderer } from "@jolly-pixel/backend.three";
import {
  ReadbackPixels,
  renderToTarget
} from "@jolly-pixel/three";
import * as THREE from "three/webgpu";

// CONSTANTS
const kSamples = 4;
const kMaxCompileRounds = 8;
const kMinAspect = 0.25;
const kMaxAspect = 4;

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

export function fitImageSize(
  aspect: number,
  edge: number
): ImageSize {
  const shape = Number.isFinite(aspect) && aspect > 0 ?
    THREE.MathUtils.clamp(aspect, kMinAspect, kMaxAspect) :
    1;
  const long = Math.max(1, Math.round(edge));

  return shape >= 1 ?
    { width: long, height: Math.max(1, Math.round(long / shape)) } :
    { width: Math.max(1, Math.round(long * shape)), height: long };
}

export async function captureImage(
  renderer: ThreeRenderer,
  scene: THREE.Object3D,
  camera: THREE.Camera,
  size: ImageSize
): Promise<Uint8Array<ArrayBuffer>> {
  const target = new THREE.RenderTarget(size.width, size.height, {
    samples: kSamples
  });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  try {
    renderToTarget(renderer.source, scene, camera, target);
    for (
      let round = 0;
      round < kMaxCompileRounds && renderer.pendingCompiles > 0;
      round++
    ) {
      await renderer.compiled();
      renderToTarget(renderer.source, scene, camera, target);
    }
    const pixels = await ReadbackPixels.fromRenderTarget(renderer.source, target);

    return await encodePng(pixels.toImageData());
  }
  finally {
    target.dispose();
  }
}

async function encodePng(
  image: ImageData
): Promise<Uint8Array<ArrayBuffer>> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("No 2D context to encode the image.");
  }
  context.putImageData(image, 0, 0);
  const blob = await canvas.convertToBlob({ type: "image/png" });

  return new Uint8Array(await blob.arrayBuffer());
}
