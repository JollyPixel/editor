// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { BlockMesh } from "@jolly-pixel/asset.voxel-model/runtime";

// CONSTANTS
const kNormalMatrix = new THREE.Matrix3();
const kVertex = new THREE.Vector3();

export class BatchPart {
  readonly mesh: BlockMesh;
  readonly geometry: THREE.BufferGeometry;
  readonly offset: number;

  readonly #matrix = new THREE.Matrix4();
  #positionVersion = -1;
  readonly #uvVersion: number;

  constructor(
    mesh: BlockMesh,
    offset: number
  ) {
    this.offset = offset;
    this.mesh = mesh;
    this.geometry = mesh.geometry;
    this.#uvVersion = attributeVersion(this.geometry, "uv");
  }

  matches(
    mesh: BlockMesh
  ): boolean {
    return mesh === this.mesh &&
      mesh.geometry === this.geometry &&
      attributeVersion(this.geometry, "uv") === this.#uvVersion;
  }

  update(
    target: THREE.BufferGeometry
  ): boolean {
    const version = attributeVersion(this.geometry, "position");
    const matrix = this.mesh.matrixWorld;

    if (version === this.#positionVersion && this.#matrix.equals(matrix)) {
      return false;
    }

    this.#positionVersion = version;
    this.#matrix.copy(matrix);

    kNormalMatrix.getNormalMatrix(matrix);
    const positions = this.geometry.getAttribute("position");
    const normals = this.geometry.getAttribute("normal");
    const targetPositions = target.getAttribute("position");
    const targetNormals = target.getAttribute("normal");

    for (let index = 0; index < positions.count; index++) {
      const vertex = this.offset + index;

      kVertex.fromBufferAttribute(positions, index).applyMatrix4(matrix);
      targetPositions.setXYZ(vertex, kVertex.x, kVertex.y, kVertex.z);

      kVertex.fromBufferAttribute(normals, index).applyNormalMatrix(kNormalMatrix);
      targetNormals.setXYZ(vertex, kVertex.x, kVertex.y, kVertex.z);
    }

    return true;
  }
}

function attributeVersion(
  geometry: THREE.BufferGeometry,
  name: string
): number {
  const attribute = geometry.getAttribute(name);

  return attribute instanceof THREE.BufferAttribute ? attribute.version : attribute.data.version;
}
