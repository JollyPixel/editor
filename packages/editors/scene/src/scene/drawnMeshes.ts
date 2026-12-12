// Import Third-party Dependencies
import type * as THREE from "three";
import { isHighlightOverlay } from "@jolly-pixel/three";

export interface DrawnMesh {
  readonly actorId: string;
  readonly batch?: boolean;
  readonly material: string;
  readonly geometry: string;
}

export type MeshOwner = (object: THREE.Object3D) => string | null;

export function* drawnMeshes(
  root: THREE.Object3D,
  ownerOf: MeshOwner,
  batchOf?: (object: THREE.Object3D) => boolean
): IterableIterator<DrawnMesh> {
  if (!root.visible || isHighlightOverlay(root)) {
    return;
  }

  const actorId = isMesh(root) ? ownerOf(root) : null;
  if (isMesh(root) && actorId !== null) {
    yield {
      actorId,
      ...batchOf === undefined ? {} : { batch: batchOf(root) },
      material: materialKey(root.material),
      geometry: String(root.geometry.id)
    };
  }

  for (const child of root.children) {
    yield* drawnMeshes(child, ownerOf, batchOf);
  }
}

function isMesh(
  object: THREE.Object3D
): object is THREE.Mesh {
  return (object as Partial<THREE.Mesh>).isMesh === true;
}

function materialKey(
  material: THREE.Material | THREE.Material[]
): string {
  return Array.isArray(material) ?
    material.map(({ id }) => id).join(",") :
    String(material.id);
}
