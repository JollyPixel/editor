// Import Internal Dependencies
import {
  pointKey,
  type NodeKey
} from "./nodeKey.ts";

// CONSTANTS
const kProbeOffset = 1 / 8;

export const NODE_EDGES = [
  { outward: [0, -1], corners: [0, 1] },
  { outward: [1, 0], corners: [1, 3] },
  { outward: [0, 1], corners: [2, 3] },
  { outward: [-1, 0], corners: [0, 2] }
] as const;
export const NODE_CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1]
] as const;

export interface SeamNode {
  readonly level: number;
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly morphEnd: number;
}

export interface NodeSeams {
  readonly edges: readonly (number | null)[];
  readonly corners: readonly (number | null)[];
  readonly edgeMorphEnds: readonly number[];
  readonly cornerMorphEnds: readonly number[];
}

interface EdgeSide {
  readonly across: readonly number[];
  readonly lod: number | null;
}

export function nodeSeams(
  nodes: readonly SeamNode[]
): NodeSeams[] {
  const index = new NodeIndex(nodes);
  const sides = nodes.map((node): EdgeSide[] => NODE_EDGES.map((_, edge) => {
    const across = index.along(node, edge);
    if (across.every((other) => nodes[other].level === node.level)) {
      return { across, lod: null };
    }

    return { across, lod: Math.max(node.level, ...across.map((other) => nodes[other].level)) };
  }));
  const edges = nodes.map((node, self) => sides[self].map(({ across, lod }, edge) => {
    const owner = coveringNeighbour(nodes, node, across);

    return owner === null ? lod : sides[owner][opposite(edge)].lod;
  }));

  const pointLods = new Map<NodeKey, number>();
  nodes.forEach((node, self) => {
    NODE_EDGES.forEach(({ corners }, edge) => {
      const lod = edges[self][edge];
      if (lod === null) {
        return;
      }
      for (const corner of corners) {
        const key = cornerKey(node, corner);
        pointLods.set(key, Math.max(pointLods.get(key) ?? lod, lod));
      }
    });
  });

  const pointMorphEnds = new Map<NodeKey, number>();
  function reach(
    key: NodeKey,
    morphEnd: number
  ): void {
    pointMorphEnds.set(key, Math.min(pointMorphEnds.get(key) ?? morphEnd, morphEnd));
  }
  nodes.forEach((node, self) => {
    NODE_CORNERS.forEach((_, corner) => reach(cornerKey(node, corner), node.morphEnd));
    for (const { across } of sides[self]) {
      for (const other of across) {
        NODE_CORNERS.forEach((_, corner) => {
          if (touches(node, nodes[other], corner)) {
            reach(cornerKey(nodes[other], corner), node.morphEnd);
          }
        });
      }
    }
  });

  return nodes.map((node, self) => {
    const owners = sides[self].map(({ across }) => coveringNeighbour(nodes, node, across));
    const corners = NODE_CORNERS.map((_, corner) => {
      for (let edge = 0; edge < NODE_EDGES.length; edge++) {
        const owner = owners[edge];
        const ends: readonly number[] = NODE_EDGES[edge].corners;
        if (owner !== null && ends.includes(corner) && !isCorner(nodes[owner], node, corner)) {
          return edges[self][edge];
        }
      }

      return pointLods.get(cornerKey(node, corner)) ?? null;
    });

    return {
      edges: edges[self],
      corners,
      edgeMorphEnds: sides[self].map(({ across }) => Math.min(
        node.morphEnd,
        ...across.map((other) => nodes[other].morphEnd)
      )),
      cornerMorphEnds: NODE_CORNERS.map((_, corner) => (
        pointMorphEnds.get(cornerKey(node, corner)) ?? node.morphEnd
      ))
    };
  });
}

class NodeIndex {
  #nodes: readonly SeamNode[];
  #bySize: [number, Map<NodeKey, number>][];
  #smallest: number;

  constructor(
    nodes: readonly SeamNode[]
  ) {
    this.#nodes = nodes;
    const bySize = new Map<number, Map<NodeKey, number>>();
    nodes.forEach((node, position) => {
      let sized = bySize.get(node.size);
      if (sized === undefined) {
        sized = new Map();
        bySize.set(node.size, sized);
      }
      sized.set(alignedKey(node.x, node.z, node.size), position);
    });
    this.#bySize = [...bySize].sort(([left], [right]) => left - right);
    this.#smallest = this.#bySize[0]?.[0] ?? 1;
  }

  along(
    node: SeamNode,
    edge: number
  ): number[] {
    const [outX, outZ] = NODE_EDGES[edge].outward;
    const result: number[] = [];
    let offset = 0;
    while (offset < node.size) {
      const x = outX === 0 ? node.x + offset + kProbeOffset : outside(node.x, node.size, outX);
      const z = outZ === 0 ? node.z + offset + kProbeOffset : outside(node.z, node.size, outZ);
      const found = this.#at(x, z);
      if (found === undefined) {
        offset += this.#smallest;
        continue;
      }

      result.push(found);
      const other = this.#nodes[found];
      offset = outX === 0 ? other.x + other.size - node.x : other.z + other.size - node.z;
    }

    return result;
  }

  #at(
    x: number,
    z: number
  ): number | undefined {
    for (const [size, sized] of this.#bySize) {
      const found = sized.get(alignedKey(x, z, size));
      if (found !== undefined) {
        return found;
      }
    }

    return undefined;
  }
}

function coveringNeighbour(
  nodes: readonly SeamNode[],
  node: SeamNode,
  across: readonly number[]
): number | null {
  return across.length === 1 && nodes[across[0]].size > node.size ? across[0] : null;
}

function opposite(
  edge: number
): number {
  return (edge + 2) % NODE_EDGES.length;
}

function cornerKey(
  node: SeamNode,
  corner: number
): NodeKey {
  const [cornerX, cornerZ] = NODE_CORNERS[corner];

  return pointKey(node.x + cornerX * node.size, node.z + cornerZ * node.size);
}

function isCorner(
  node: SeamNode,
  of: SeamNode,
  corner: number
): boolean {
  const [cornerX, cornerZ] = NODE_CORNERS[corner];
  const x = of.x + cornerX * of.size;
  const z = of.z + cornerZ * of.size;

  return (x === node.x || x === node.x + node.size) && (z === node.z || z === node.z + node.size);
}

function touches(
  node: SeamNode,
  of: SeamNode,
  corner: number
): boolean {
  const [cornerX, cornerZ] = NODE_CORNERS[corner];
  const x = of.x + cornerX * of.size;
  const z = of.z + cornerZ * of.size;

  return x >= node.x && x <= node.x + node.size && z >= node.z && z <= node.z + node.size;
}

function outside(
  start: number,
  size: number,
  direction: number
): number {
  return direction < 0 ? start - kProbeOffset : start + size + kProbeOffset;
}

function alignedKey(
  x: number,
  z: number,
  size: number
): NodeKey {
  return pointKey(Math.floor(x / size), Math.floor(z / size));
}
