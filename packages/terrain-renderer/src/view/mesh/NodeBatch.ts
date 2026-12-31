// Import Third-party Dependencies
import * as THREE from "three";
import type { MeshStandardNodeMaterial } from "three/webgpu";

// Import Internal Dependencies
import {
  NODE_RESOLUTION,
  type LodRanges
} from "../lod/LodRanges.ts";
import type { SelectedNode } from "../lod/QuadtreeSelection.ts";
import {
  GRID_ATTRIBUTE,
  NODE_DATA_ATTRIBUTE,
  NODE_FADE_ATTRIBUTE,
  NODE_MORPH_CORNERS_ATTRIBUTE,
  NODE_MORPH_EDGES_ATTRIBUTE,
  NODE_SEAM_CORNERS_ATTRIBUTE,
  NODE_SEAM_EDGES_ATTRIBUTE
} from "../shading/terrainNodes.ts";
import {
  NO_MORPH,
  SEAM_NONE
} from "../shading/vertexSurface.ts";
import type { NodeMeshData } from "./buildGridMesh.ts";

// CONSTANTS
const kInitialCapacity = 64;
const kInstanceAttributes = [
  [NODE_DATA_ATTRIBUTE, 4],
  [NODE_FADE_ATTRIBUTE, 2],
  [NODE_SEAM_EDGES_ATTRIBUTE, 4],
  [NODE_SEAM_CORNERS_ATTRIBUTE, 4],
  [NODE_MORPH_EDGES_ATTRIBUTE, 4],
  [NODE_MORPH_CORNERS_ATTRIBUTE, 4]
] as const;

export interface DrawnNode {
  readonly node: SelectedNode;
  /**
   * Share of the node's pixels drawn, from 0 to 1: the share it has gained
   * when `incoming`, otherwise the share it has lost.
   */
  readonly progress: number;
  readonly incoming: boolean;
}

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
    geometry.setAttribute("position", new THREE.BufferAttribute(gridPositions(data), 3));
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.#reserve(kInitialCapacity);
  }

  write(
    nodes: readonly DrawnNode[],
    ranges: LodRanges
  ): void {
    if (nodes.length > this.#capacity) {
      this.#reserve(Math.max(nodes.length, this.#capacity * 2));
    }

    const geometry = this.mesh.geometry;
    const data = geometry.getAttribute(NODE_DATA_ATTRIBUTE);
    const fade = geometry.getAttribute(NODE_FADE_ATTRIBUTE);
    const edges = geometry.getAttribute(NODE_SEAM_EDGES_ATTRIBUTE);
    const corners = geometry.getAttribute(NODE_SEAM_CORNERS_ATTRIBUTE);
    const morphEdges = geometry.getAttribute(NODE_MORPH_EDGES_ATTRIBUTE);
    const morphCorners = geometry.getAttribute(NODE_MORPH_CORNERS_ATTRIBUTE);
    nodes.forEach(({ node, progress, incoming }, index) => {
      const spacing = ranges.nodeSize(node.level) / NODE_RESOLUTION;
      data.setXYZW(index, node.x, node.z, spacing, morphDistance(node.morphEnd));
      fade.setXY(index, progress, incoming ? 1 : 0);
      edges.setXYZW(index, ...seamLods(node.seams.edges));
      corners.setXYZW(index, ...seamLods(node.seams.corners));
      morphEdges.setXYZW(index, ...morphDistances(node.seams.edgeMorphEnds));
      morphCorners.setXYZW(index, ...morphDistances(node.seams.cornerMorphEnds));
    });
    for (const [name] of kInstanceAttributes) {
      geometry.getAttribute(name).needsUpdate = true;
    }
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
    for (const [name, components] of kInstanceAttributes) {
      this.mesh.geometry.setAttribute(
        name,
        new THREE.InstancedBufferAttribute(new Float32Array(capacity * components), components)
      );
    }
  }
}

function seamLods(
  lods: readonly (number | null)[]
): [number, number, number, number] {
  const [first, second, third, fourth] = lods.map((lod) => lod ?? SEAM_NONE);

  return [first, second, third, fourth];
}

function morphDistance(
  morphEnd: number
): number {
  return Number.isFinite(morphEnd) ? morphEnd : NO_MORPH;
}

function morphDistances(
  morphEnds: readonly number[]
): [number, number, number, number] {
  const [first, second, third, fourth] = morphEnds.map(morphDistance);

  return [first, second, third, fourth];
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
