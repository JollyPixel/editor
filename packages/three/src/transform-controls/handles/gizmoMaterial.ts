// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  attribute,
  cameraProjectionMatrix,
  Fn,
  modelViewMatrix,
  positionLocal,
  screenDPR,
  screenSize,
  uniformArray,
  varying,
  vec4
} from "three/tsl";

// Import Internal Dependencies
import { OUTLINE_OFFSET_ATTRIBUTE } from "./outline.ts";

// CONSTANTS
export const PART_ATTRIBUTE = "gizmoPart";

export interface GizmoMaterialOptions {
  transforms: THREE.Matrix4[];
  tints: THREE.Vector4[];
  clips: THREE.Vector4[];
  depthTest: boolean;
}

export function createGizmoMaterial(
  options: GizmoMaterialOptions
): THREE.MeshBasicNodeMaterial {
  const { transforms, tints, clips, depthTest } = options;

  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthTest,
    depthWrite: false,
    fog: false,
    toneMapped: false
  });
  const part = attribute<"vec2">(PART_ATTRIBUTE, "vec2");
  const slot = part.x.toInt();
  const transform = uniformArray<"mat4">(transforms, "mat4").element(slot);
  const tint = uniformArray<"vec4">(tints, "vec4").element(slot);
  const clip = uniformArray<"vec4">(clips, "vec4").element(slot);

  material.vertexNode = Fn(() => {
    const modelScale = modelViewMatrix.mul(vec4(1, 0, 0, 0)).xyz.length();
    const direction = modelViewMatrix
      .mul(transform.mul(vec4(attribute<"vec3">(OUTLINE_OFFSET_ATTRIBUTE, "vec3"), 0)))
      .xy
      .div(modelScale);
    const clipPosition = cameraProjectionMatrix
      .mul(modelViewMatrix)
      .mul(transform.mul(vec4(positionLocal, 1)));
    const offset = direction
      .mul(screenDPR.mul(2))
      .div(screenSize)
      .mul(clipPosition.w);

    return vec4(clipPosition.xy.add(offset), clipPosition.zw);
  })();
  material.colorNode = varying(vec4(tint.rgb, tint.a.mul(part.y)));
  material.maskNode = varying(positionLocal.dot(clip.xyz).add(clip.w))
    .greaterThanEqual(0);

  return material;
}
