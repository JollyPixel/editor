// Import Third-party Dependencies
import * as THREE from "three";
import type { MeshStandardNodeMaterial } from "three/webgpu";

// Import Internal Dependencies
import {
  LEAF_NODE_SIZE,
  type LodRanges
} from "../lod/LodRanges.ts";
import type { SelectedNode } from "../lod/QuadtreeSelection.ts";
import {
  GRID_ATTRIBUTE,
  MORPH_OFFSETS_ATTRIBUTE,
  NODE_DATA_ATTRIBUTE,
  NODE_MORPH_ATTRIBUTE
} from "../shading/terrainNodes.ts";
import type { NodeMeshData } from "./buildGridMesh.ts";

// CONSTANTS
export const NODE_RESOLUTION = LEAF_NODE_SIZE;
const kInitialCapacity = 64;

export class NodeBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, MeshStandardNodeMaterial>;

  #capacity = 0;

  constructor(
    data: NodeMeshData,
    material: MeshStandardNodeMaterial
  ) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geometry.setAttribute(GRID_ATTRIBUTE, new THREE.BufferAttribute(data.grid, 4));
    geometry.setAttribute(MORPH_OFFSETS_ATTRIBUTE, new THREE.BufferAttribute(data.morph, 4));
    geometry.setAttribute("position", new THREE.BufferAttribute(gridPositions(data), 3));
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.#reserve(kInitialCapacity);
  }

  write(
    nodes: readonly SelectedNode[],
    ranges: LodRanges
  ): void {
    if (nodes.length > this.#capacity) {
      this.#reserve(Math.max(nodes.length, this.#capacity * 2));
    }

    const geometry = this.mesh.geometry;
    const data = geometry.getAttribute(NODE_DATA_ATTRIBUTE);
    const morph = geometry.getAttribute(NODE_MORPH_ATTRIBUTE);
    nodes.forEach((node, index) => {
      const spacing = ranges.nodeSize(node.level) / NODE_RESOLUTION;
      data.setXYZW(index, node.x, node.z, spacing, spacing);
      morph.setXYZ(
        index,
        ranges.morphStart(node.level) * node.bias,
        ranges.morphEnd(node.level) * node.bias,
        node.skirts
      );
    });
    data.needsUpdate = true;
    morph.needsUpdate = true;
    geometry.instanceCount = nodes.length;
    this.mesh.visible = nodes.length > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }

  #reserve(
    capacity: number
  ): void {
    this.#capacity = capacity;
    this.mesh.geometry.setAttribute(
      NODE_DATA_ATTRIBUTE,
      new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    );
    this.mesh.geometry.setAttribute(
      NODE_MORPH_ATTRIBUTE,
      new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    );
  }
}

function gridPositions(
  data: NodeMeshData
): Float32Array {
  const positions = new Float32Array(data.grid.length / 4 * 3);
  for (let vertex = 0; vertex < positions.length / 3; vertex++) {
    positions[vertex * 3] = data.grid[vertex * 4];
    positions[vertex * 3 + 2] = data.grid[vertex * 4 + 1];
  }

  return positions;
}
