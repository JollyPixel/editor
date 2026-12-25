// Import Third-party Dependencies
import * as THREE from "three";

export function cameraAt(
  position: THREE.Vector3Like,
  pitch = -Math.PI / 2
): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.copy(position);
  camera.rotation.x = pitch;
  camera.updateMatrixWorld(true);

  return camera;
}
