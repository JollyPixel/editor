// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

export type BatchableMesh = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

interface MeshFlags {
  isInstancedMesh?: boolean;
  isBatchedMesh?: boolean;
  isSkinnedMesh?: boolean;
}

interface GeometryFlags {
  isInstancedBufferGeometry?: boolean;
}

export function batchKey(
  object: THREE.Object3D
): string | null {
  if (!isPlainMesh(object)) {
    return null;
  }

  const { geometry, material } = object;
  const signature = Array.isArray(material) ? null : geometrySignature(geometry);
  if (signature === null) {
    return null;
  }

  return [
    (material as THREE.Material).id,
    object.castShadow ? 1 : 0,
    object.receiveShadow ? 1 : 0,
    object.layers.mask,
    object.renderOrder,
    signature
  ].join("|");
}

function isPlainMesh(
  object: THREE.Object3D
): object is THREE.Mesh {
  const flags = object as THREE.Object3D & MeshFlags;

  return (object as Partial<THREE.Mesh>).isMesh === true &&
    flags.isInstancedMesh !== true &&
    flags.isBatchedMesh !== true &&
    flags.isSkinnedMesh !== true;
}

function geometrySignature(
  geometry: THREE.BufferGeometry
): string | null {
  const { drawRange, morphAttributes } = geometry;
  if (
    (geometry as THREE.BufferGeometry & GeometryFlags).isInstancedBufferGeometry === true ||
    Object.keys(morphAttributes).length > 0 ||
    drawRange.start !== 0 ||
    drawRange.count !== Infinity ||
    geometry.getAttribute("position") === undefined
  ) {
    return null;
  }

  const attributes = Object.keys(geometry.attributes)
    .sort()
    .map((name) => {
      const { itemSize, normalized, array } = geometry.getAttribute(name);

      return `${name}:${itemSize}:${normalized ? 1 : 0}:${array.constructor.name}`;
    });

  return `${geometry.index === null ? "flat" : "indexed"};${attributes.join(",")}`;
}
