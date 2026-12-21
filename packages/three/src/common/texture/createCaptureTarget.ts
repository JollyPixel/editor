// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// CONSTANTS
const kSamples = 4;

export function createCaptureTarget(
  width = 1,
  height = 1
): THREE.RenderTarget {
  const target = new THREE.RenderTarget(width, height, {
    samples: kSamples
  });
  target.texture.colorSpace = THREE.SRGBColorSpace;

  return target;
}
