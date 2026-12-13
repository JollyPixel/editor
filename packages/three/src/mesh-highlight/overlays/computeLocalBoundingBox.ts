// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { geometryBounds } from "./geometryBounds.ts";
import { isHighlightOverlay } from "./HighlightOverlay.ts";

// CONSTANTS
const kInverseTargetWorld = new THREE.Matrix4();
const kRelativeMatrix = new THREE.Matrix4();
const kMeshLocalBox = new THREE.Box3();

export interface LocalBoundingBoxOptions {
  include?: (object: THREE.Object3D) => boolean;
}

export function computeLocalBoundingBox(
  target: THREE.Object3D,
  options: LocalBoundingBoxOptions = {}
): THREE.Box3 {
  const { include } = options;
  target.updateWorldMatrix(true, true);
  kInverseTargetWorld.copy(target.matrixWorld).invert();
  const box = new THREE.Box3();

  const pending = [target];
  for (let object = pending.pop(); object !== undefined; object = pending.pop()) {
    if (
      object !== target &&
      (isHighlightOverlay(object) || include?.(object) === false)
    ) {
      continue;
    }
    if (object instanceof THREE.Mesh) {
      kRelativeMatrix.multiplyMatrices(
        kInverseTargetWorld,
        object.matrixWorld
      );
      box.union(
        kMeshLocalBox
          .copy(meshBounds(object))
          .applyMatrix4(kRelativeMatrix)
      );
    }
    for (const child of object.children) {
      pending.push(child);
    }
  }

  return box;
}

function meshBounds(
  mesh: THREE.Mesh
): THREE.Box3 {
  if (
    mesh instanceof THREE.InstancedMesh ||
    mesh instanceof THREE.BatchedMesh
  ) {
    if (mesh.boundingBox === null) {
      mesh.computeBoundingBox();
    }
    if (mesh.boundingBox === null) {
      throw new Error("computeLocalBoundingBox: the mesh has no bounding box.");
    }

    return mesh.boundingBox;
  }

  return geometryBounds(mesh.geometry);
}
