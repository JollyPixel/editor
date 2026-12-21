// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { GizmoPart } from "./GizmoPart.ts";
import { PART_ATTRIBUTE } from "./gizmoMaterial.ts";
import { OUTLINE_OFFSET_ATTRIBUTE } from "./outline.ts";

export function mergeGizmoParts(
  parts: readonly GizmoPart[]
): THREE.BufferGeometry {
  const vertexCount = parts.reduce(
    (count, part) => count + part.vertexCount,
    0
  );
  const positions = new Float32Array(vertexCount * 3);
  const offsets = new Float32Array(vertexCount * 3);
  const slots = new Float32Array(vertexCount * 2);

  let first = 0;
  for (const [slot, { geometry, vertexCount: count }] of parts.entries()) {
    const color = geometry.getAttribute("color");
    positions.set(geometry.getAttribute("position").array, first * 3);
    if (geometry.hasAttribute(OUTLINE_OFFSET_ATTRIBUTE)) {
      offsets.set(
        geometry.getAttribute(OUTLINE_OFFSET_ATTRIBUTE).array,
        first * 3
      );
    }
    for (let vertex = 0; vertex < count; vertex++) {
      const alpha = color === undefined ? 1 : color.getW(vertex);
      slots.set([slot, alpha], (first + vertex) * 2);
    }
    first += count;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute(
    OUTLINE_OFFSET_ATTRIBUTE,
    new THREE.BufferAttribute(offsets, 3)
  );
  geometry.setAttribute(PART_ATTRIBUTE, new THREE.BufferAttribute(slots, 2));

  return geometry;
}
