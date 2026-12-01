// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type {
  FaceSide,
  FaceSides
} from "./FaceDirectionRanges.ts";

// CONSTANTS
const kEdgeOnEpsilon = 1e-6;
const kFlippedSide: Record<THREE.Side, THREE.Side> = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide
};
const kInverse = new THREE.Matrix4();
const kLocal = new THREE.Vector3();

export function rasterizedSide(
  scene: THREE.Scene,
  material: THREE.Material,
  shadowMapType: THREE.ShadowMapType
): THREE.Side {
  const override = scene.overrideMaterial;
  if (override === null || !material.allowOverride) {
    return material.side;
  }
  if (!("isShadowPassMaterial" in override)) {
    return override.side;
  }
  if (material.shadowSide !== null) {
    return material.shadowSide;
  }

  return shadowMapType === THREE.VSMShadowMap ?
    material.side :
    kFlippedSide[material.side];
}

export function facingSides(
  camera: THREE.Camera,
  matrixWorld: THREE.Matrix4,
  bounds: THREE.Box3,
  side: THREE.Side,
  target: FaceSides
): void {
  if (side === THREE.DoubleSide) {
    target.fill("both");

    return;
  }

  kInverse.copy(matrixWorld).invert();
  if (isPerspective(camera)) {
    kLocal.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(kInverse);
    for (let axis = 0; axis < 3; axis++) {
      const eye = kLocal.getComponent(axis);
      target[axis] = sideFromEye(
        eye,
        bounds.min.getComponent(axis),
        bounds.max.getComponent(axis)
      );
    }
  }
  else if (isOrthographic(camera)) {
    kLocal.setFromMatrixColumn(camera.matrixWorld, 2).transformDirection(kInverse);
    for (let axis = 0; axis < 3; axis++) {
      target[axis] = sideFromBackward(kLocal.getComponent(axis));
    }
  }
  else {
    target.fill("both");

    return;
  }

  if (side === THREE.BackSide) {
    for (let axis = 0; axis < 3; axis++) {
      target[axis] = opposite(target[axis]);
    }
  }
}

function isPerspective(
  camera: THREE.Camera
): boolean {
  return "isPerspectiveCamera" in camera && !("isArrayCamera" in camera);
}

function isOrthographic(
  camera: THREE.Camera
): boolean {
  return "isOrthographicCamera" in camera;
}

function sideFromEye(
  eye: number,
  min: number,
  max: number
): FaceSide {
  if (eye >= max) {
    return "positive";
  }

  return eye <= min ? "negative" : "both";
}

function sideFromBackward(
  backward: number
): FaceSide {
  if (backward > kEdgeOnEpsilon) {
    return "positive";
  }

  return backward < -kEdgeOnEpsilon ? "negative" : "both";
}

function opposite(
  side: FaceSide
): FaceSide {
  if (side === "both") {
    return side;
  }

  return side === "positive" ? "negative" : "positive";
}
