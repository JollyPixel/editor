// Import Third-party Dependencies
import * as THREE from "three";
import { snapValue } from "@jolly-pixel/three";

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
  const snap = step ?? 0;
  target.position.set(
    snapValue(position.x, snap),
    snapValue(position.y, snap),
    snapValue(position.z, snap)
  );
  target.origin
    .copy(position)
    .sub(target.position)
    .applyQuaternion(kInverse.copy(quaternion).invert());

  return target;
}
