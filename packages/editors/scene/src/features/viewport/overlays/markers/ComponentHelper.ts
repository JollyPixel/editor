// Import Third-party Dependencies
import type * as THREE from "three";

export interface ComponentHelper {
  readonly root: THREE.Object3D & { selected: boolean; };
  readonly bounds?: () => THREE.Box3;
  sync(): void;
  dispose(): void;
}
