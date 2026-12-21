// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { clientToNdc } from "./clientToNdc.ts";
import type { ClientTarget } from "./projectToClient.ts";

// CONSTANTS
const kPointer = new THREE.Vector2();

export type ClientPointer = Pick<MouseEvent, "clientX" | "clientY">;

export function castPointer(
  camera: THREE.Camera,
  canvas: ClientTarget,
  pointer: ClientPointer,
  target = new THREE.Raycaster()
): THREE.Raycaster | null {
  if (clientToNdc(canvas, pointer.clientX, pointer.clientY, kPointer) === null) {
    return null;
  }
  target.setFromCamera(kPointer, camera);

  return target;
}
