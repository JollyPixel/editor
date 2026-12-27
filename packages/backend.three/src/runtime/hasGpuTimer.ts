// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

export function hasGpuTimer(
  renderer: THREE.WebGPURenderer
): boolean {
  const backend: object = renderer.backend;

  return "hasTimestamp" in backend && backend.hasTimestamp === true;
}
