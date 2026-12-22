// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  type ContourChain,
  ContourGeometry
} from "./ContourGeometry.ts";
import type { ContourTopology } from "./ContourTopology.ts";
import type {
  SilhouetteShape,
  SilhouetteView
} from "./HighlightSilhouette.ts";

interface EdgeWalk {
  vertices: number[];
  edges: number[];
}

export class MeshContour implements SilhouetteShape {
  static #created = 0;

  readonly topology: ContourTopology;

  #id = MeshContour.#created++;
  #eye = new THREE.Vector3();
  #contour: number[] = [];
  #view: SilhouetteView | null = null;
  #revision = 0;

  constructor(
    topology: ContourTopology
  ) {
    this.topology = topology;
  }

  viewFrom(
    localCameraPosition: THREE.Vector3
  ): SilhouetteView {
    if (this.#view !== null && this.#eye.equals(localCameraPosition)) {
      return this.#view;
    }
    this.#eye.copy(localCameraPosition);

    const edges = this.topology.edgesFacing(localCameraPosition);
    if (this.#view !== null && sameNumbers(edges, this.#contour)) {
      return this.#view;
    }
    this.#contour = edges;
    this.#view = this.#describeContour(edges);

    return this.#view;
  }

  #describeContour(
    edges: readonly number[]
  ): SilhouetteView {
    return {
      key: `contour:${this.#id}:${this.#revision++}`,
      build: (rings, reusable) => {
        const chains = this.#chains(edges);
        const geometry = reusable instanceof ContourGeometry &&
          reusable.write(chains, rings) ?
          reusable :
          new ContourGeometry(chains, rings);

        return {
          geometry,
          outerColorStart: geometry.outerColorStart
        };
      }
    };
  }

  #chains(
    contour: readonly number[]
  ): ContourChain[] {
    const { topology } = this;
    const edgesAt = new Map<number, number[]>();
    for (const edge of contour) {
      for (const vertex of [topology.edgeStart(edge), topology.edgeEnd(edge)]) {
        const around = edgesAt.get(vertex);
        if (around === undefined) {
          edgesAt.set(vertex, [edge]);
        }
        else {
          around.push(edge);
        }
      }
    }

    const used = new Set<number>();
    const chains: ContourChain[] = [];
    for (const edge of contour) {
      if (used.has(edge)) {
        continue;
      }
      used.add(edge);
      const walk: EdgeWalk = {
        vertices: [topology.edgeStart(edge), topology.edgeEnd(edge)],
        edges: [edge]
      };
      this.#extendWalk(walk, edgesAt, used);
      const closed = walk.vertices.length > 2 && walk.vertices[0] === walk.vertices.at(-1);
      if (closed) {
        walk.vertices.pop();
      }
      else {
        walk.vertices.reverse();
        walk.edges.reverse();
        this.#extendWalk(walk, edgesAt, used);
      }
      chains.push({
        points: walk.vertices.map((vertex) => topology.pointAt(vertex)),
        outwards: walk.edges.map((walked) => topology.edgeOutward(walked)),
        closed
      });
    }

    return chains;
  }

  #extendWalk(
    walk: EdgeWalk,
    edgesAt: ReadonlyMap<number, number[]>,
    used: Set<number>
  ): void {
    const { topology } = this;
    for (;;) {
      const vertex = walk.vertices[walk.vertices.length - 1];
      const around = edgesAt.get(vertex) ?? [];
      const last = walk.edges[walk.edges.length - 1];
      const next = around.length === 2 ? around.find((edge) => edge !== last) : undefined;
      if (next === undefined || used.has(next)) {
        return;
      }
      used.add(next);
      walk.edges.push(next);
      walk.vertices.push(
        topology.edgeStart(next) === vertex ? topology.edgeEnd(next) : topology.edgeStart(next)
      );
    }
  }
}

export function sameNumbers(
  left: readonly number[],
  right: readonly number[]
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) {
      return false;
    }
  }

  return true;
}
