// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  UV_EDGE_ATTRIBUTE,
  UV_REGION_ATTRIBUTE
} from "#src/runtime/mesh-texturing/uvRegion.ts";
import type { FaceRanges } from "#src/runtime/mesh-texturing/types.ts";

// CONSTANTS
export const NO_EDGE = [0, 0, 1];
export const FACE_UVS = [0, 1, 1, 1, 0, 0, 1, 0];
export const BOX_FACE_RANGES: FaceRanges = {
  right: [{ start: 0, count: 4 }],
  left: [{ start: 4, count: 4 }],
  top: [{ start: 8, count: 4 }],
  bottom: [{ start: 12, count: 4 }],
  front: [{ start: 16, count: 4 }],
  back: [{ start: 20, count: 4 }]
};

export function uvGeometry(
  uvs: number[]
): THREE.BufferGeometry {
  return new THREE.BufferGeometry().setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(uvs, 2)
  );
}

export function boxGeometry(): THREE.BufferGeometry {
  return uvGeometry(Array.from({ length: 6 }, () => FACE_UVS).flat());
}

export function readUvs(
  geometry: THREE.BufferGeometry
): number[] {
  const attribute = geometry.getAttribute("uv");

  return Array.from(
    { length: attribute.count },
    (_, index) => [attribute.getX(index), attribute.getY(index)]
  ).flat();
}

export function readUv(
  geometry: THREE.BufferGeometry,
  index: number
): number[] {
  return readUvs(geometry).slice(index * 2, (index * 2) + 2);
}

export function readRegion(
  geometry: THREE.BufferGeometry,
  index: number
): number[] {
  return Array.from(
    geometry.getAttribute(UV_REGION_ATTRIBUTE).array.slice(index * 4, (index * 4) + 4)
  );
}

export function readEdge(
  geometry: THREE.BufferGeometry,
  index: number
): number[] {
  return Array.from(
    geometry.getAttribute(UV_EDGE_ATTRIBUTE).array.slice(index * 3, (index * 3) + 3)
  );
}
