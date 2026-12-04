// Import Third-party Dependencies
import * as THREE from "three";

// CONSTANTS
const kInverse = new THREE.Quaternion();

export interface GridAnchor {
  position: THREE.Vector3;
  origin: THREE.Vector3;
}

export function gridAnchor(
  position: Readonly<THREE.Vector3>,
  quaternion: Readonly<THREE.Quaternion>,
  step: number | null,
  target: GridAnchor
): GridAnchor {
  target.position.set(
    snap(position.x, step),
    snap(position.y, step),
    snap(position.z, step)
  );
  target.origin
    .copy(position)
    .sub(target.position)
    .applyQuaternion(kInverse.copy(quaternion).invert());

  return target;
}

function snap(
  value: number,
  step: number | null
): number {
  return step === null ? value : Math.round(value / step) * step;
}
