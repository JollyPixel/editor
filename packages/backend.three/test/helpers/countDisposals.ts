// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

export function countDisposals(
  target: unknown
): () => number {
  assert.ok(target instanceof THREE.EventDispatcher);
  let count = 0;
  target.addEventListener("dispose", () => count++);

  return () => count;
}
