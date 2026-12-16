// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import type { VoxelCoord } from "../../document/world/types.ts";
import type {
  ChunkGeometryKey,
  PulledChunkGeometry,
  PulledChunkMesh
} from "../meshing/index.ts";
import type { ChunkMaterialCache } from "../shading/ChunkMaterialCache.ts";

export interface ChunkMeshPlacement {
  name: string;
  origin: Readonly<VoxelCoord>;
  scale: number;
  far: boolean;
  visible: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface ChunkMeshParts<TMesh extends THREE.Mesh = THREE.Mesh> {
  meshes: TMesh[];
  geometryKeys: ChunkGeometryKey[];
}

export type ChunkMeshFactory<TMesh extends PulledChunkMesh> = (
  geometry: PulledChunkGeometry,
  material: THREE.Material
) => TMesh;

export function placeChunkMeshes<TMesh extends PulledChunkMesh>(
  root: THREE.Group,
  materials: ChunkMaterialCache,
  geometries: Map<ChunkGeometryKey, PulledChunkGeometry>,
  placement: ChunkMeshPlacement,
  createMesh: ChunkMeshFactory<TMesh>
): ChunkMeshParts<TMesh> {
  const { name, origin, scale, far } = placement;
  const parts: ChunkMeshParts<TMesh> = {
    meshes: [],
    geometryKeys: []
  };
  for (const [geometryKey, geometry] of geometries) {
    const material = materials.resolve(geometryKey, far, scale);
    const mesh = createMesh(geometry, material);
    mesh.name = `${name}:${geometryKey}`;
    mesh.userData.voxelChunk = name;
    mesh.position.set(origin.x, origin.y, origin.z);
    mesh.scale.setScalar(scale);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.visible = placement.visible;
    mesh.castShadow = placement.castShadow;
    mesh.receiveShadow = placement.receiveShadow;
    materials.retain(material);

    root.add(mesh);
    mesh.updateWorldMatrix(true, false);
    parts.meshes.push(mesh);
    parts.geometryKeys.push(geometryKey);
  }

  return parts;
}

export function swapFarMaterials(
  materials: ChunkMaterialCache,
  parts: ChunkMeshParts,
  far: boolean,
  scale: number,
  released: THREE.Material[]
): boolean {
  let swapped = false;
  parts.meshes.forEach((mesh, index) => {
    const material = materials.resolve(parts.geometryKeys[index], far, scale);
    if (material === mesh.material) {
      return;
    }

    materials.retain(material);
    released.push(mesh.material as THREE.Material);
    mesh.material = material;
    swapped = true;
  });

  return swapped;
}

export function disposeChunkMeshes(
  root: THREE.Group,
  materials: ChunkMaterialCache,
  meshes: Iterable<THREE.Mesh>
): void {
  for (const mesh of meshes) {
    root.remove(mesh);
    mesh.geometry.dispose();

    const meshMaterials = Array.isArray(mesh.material) ?
      mesh.material :
      [mesh.material];
    for (const material of meshMaterials) {
      materials.release(material);
    }
  }
}
