// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { positionVersion } from "./geometryBounds.ts";

// CONSTANTS
const kWeldPrecision = 1e4;
const kDegenerateArea = 1e-12;
const kNone = -1;
const kHashX = 73856093;
const kHashY = 19349663;
const kHashZ = 83492791;
const kStart = new THREE.Vector3();
const kSideA = new THREE.Vector3();
const kSideB = new THREE.Vector3();
const kNormal = new THREE.Vector3();
const kAway = new THREE.Vector3();
const kToOpposite = new THREE.Vector3();
const kScanned = new WeakMap<THREE.BufferGeometry, ScannedTopology>();

type PositionAttribute =
  | THREE.BufferAttribute
  | THREE.InterleavedBufferAttribute;

interface ScannedTopology {
  position: PositionAttribute;
  positionVersion: number;
  index: THREE.BufferAttribute | null;
  indexVersion: number;
  topology: ContourTopology;
}

interface WeldedVertices {
  points: Float32Array;
  vertexOf: Int32Array;
}

export class ContourTopology {
  #points: Float32Array;
  #planes: Float64Array;
  #facing: Uint8Array;
  #from: Int32Array;
  #to: Int32Array;
  #firstFace: Int32Array;
  #secondFace: Int32Array;
  #furtherFaces = new Map<number, number[]>();
  #outwards: Float64Array;

  constructor(
    geometry: THREE.BufferGeometry
  ) {
    const { points, vertexOf } = weldVertices(geometry.getAttribute("position"));
    this.#points = points;

    const index = geometry.getIndex();
    const corners = index?.count ?? vertexOf.length;
    const triangles = Math.floor(corners / 3);
    const maxEdges = triangles * 3;
    const planes = new Float64Array(triangles * 4);
    const from = new Int32Array(maxEdges);
    const to = new Int32Array(maxEdges);
    const firstFace = new Int32Array(maxEdges);
    const secondFace = new Int32Array(maxEdges).fill(kNone);
    const outwards = new Float64Array(maxEdges * 3);
    const table = createHashTable(maxEdges);
    const triangle = [0, 0, 0];
    let faces = 0;
    let edges = 0;

    for (let corner = 0; corner < maxEdges; corner += 3) {
      for (let side = 0; side < 3; side++) {
        triangle[side] = vertexOf[index?.getX(corner + side) ?? corner + side];
      }
      kStart.fromArray(points, triangle[0] * 3);
      kSideA.fromArray(points, triangle[1] * 3).sub(kStart);
      kSideB.fromArray(points, triangle[2] * 3).sub(kStart);
      kNormal.crossVectors(kSideA, kSideB);
      if (kNormal.lengthSq() <= kDegenerateArea) {
        continue;
      }
      kNormal.normalize();
      const face = faces++;
      kNormal.toArray(planes, face * 4);
      planes[(face * 4) + 3] = kNormal.dot(kStart);

      for (let side = 0; side < 3; side++) {
        const start = triangle[side];
        const end = triangle[(side + 1) % 3];
        const low = Math.min(start, end);
        const high = Math.max(start, end);
        let slot = hash(low, high, 0) & (table.length - 1);
        let edge = table[slot];
        while (
          edge !== kNone &&
          (Math.min(from[edge], to[edge]) !== low || Math.max(from[edge], to[edge]) !== high)
        ) {
          slot = (slot + 1) & (table.length - 1);
          edge = table[slot];
        }

        if (edge === kNone) {
          edge = edges++;
          table[slot] = edge;
          from[edge] = start;
          to[edge] = end;
          firstFace[edge] = face;
        }
        else if (secondFace[edge] === kNone) {
          secondFace[edge] = face;
        }
        else {
          const further = this.#furtherFaces.get(edge) ?? [];
          further.push(face);
          this.#furtherFaces.set(edge, further);
        }
        this.#pointAway(start, end, triangle[(side + 2) % 3]);
        outwards[edge * 3] += kAway.x;
        outwards[(edge * 3) + 1] += kAway.y;
        outwards[(edge * 3) + 2] += kAway.z;
      }
    }

    for (let edge = 0; edge < edges; edge++) {
      kAway.fromArray(outwards, edge * 3);
      if (kAway.lengthSq() <= kDegenerateArea) {
        kAway.fromArray(planes, firstFace[edge] * 4);
      }
      kAway.normalize().toArray(outwards, edge * 3);
    }

    this.#planes = planes.slice(0, faces * 4);
    this.#facing = new Uint8Array(faces);
    this.#from = from.slice(0, edges);
    this.#to = to.slice(0, edges);
    this.#firstFace = firstFace.slice(0, edges);
    this.#secondFace = secondFace.slice(0, edges);
    this.#outwards = outwards.slice(0, edges * 3);
  }

  static scan(
    geometry: THREE.BufferGeometry
  ): ContourTopology {
    const position = geometry.getAttribute("position");
    const index = geometry.getIndex();
    const source = {
      position,
      positionVersion: positionVersion(position),
      index,
      indexVersion: index?.version ?? 0
    };
    const scanned = kScanned.get(geometry);
    if (
      scanned?.position === source.position &&
      scanned.positionVersion === source.positionVersion &&
      scanned.index === source.index &&
      scanned.indexVersion === source.indexVersion
    ) {
      return scanned.topology;
    }

    const topology = new ContourTopology(geometry);
    kScanned.set(geometry, {
      ...source,
      topology
    });

    return topology;
  }

  edgesFacing(
    eye: THREE.Vector3Like
  ): number[] {
    const { x, y, z } = eye;
    const planes = this.#planes;
    const facing = this.#facing;
    for (let at = 0, face = 0; face < facing.length; face++, at += 4) {
      const height = (planes[at] * x) + (planes[at + 1] * y) + (planes[at + 2] * z);
      facing[face] = height > planes[at + 3] ? 1 : 0;
    }

    const contour: number[] = [];
    const firstFace = this.#firstFace;
    const secondFace = this.#secondFace;
    const hasFurtherFaces = this.#furtherFaces.size > 0;
    for (let edge = 0; edge < firstFace.length; edge++) {
      const second = secondFace[edge];
      const front = facing[firstFace[edge]];
      if (
        second === kNone ||
        front !== facing[second] ||
        (hasFurtherFaces && this.#furtherFaces.get(edge)?.some((face) => facing[face] !== front))
      ) {
        contour.push(edge);
      }
    }

    return contour;
  }

  edgeStart(
    edge: number
  ): number {
    return this.#from[edge];
  }

  edgeEnd(
    edge: number
  ): number {
    return this.#to[edge];
  }

  pointAt(
    vertex: number
  ): THREE.Vector3 {
    return new THREE.Vector3().fromArray(this.#points, vertex * 3);
  }

  edgeOutward(
    edge: number
  ): THREE.Vector3 {
    return new THREE.Vector3().fromArray(this.#outwards, edge * 3);
  }

  #pointAway(
    start: number,
    end: number,
    opposite: number
  ): void {
    kStart.fromArray(this.#points, start * 3);
    kSideA.fromArray(this.#points, end * 3).sub(kStart);
    kToOpposite.fromArray(this.#points, opposite * 3).sub(kStart);
    kAway.crossVectors(kSideA, kNormal).normalize();
    if (kAway.dot(kToOpposite) > 0) {
      kAway.negate();
    }
  }
}

function weldVertices(
  position: PositionAttribute
): WeldedVertices {
  const { count } = position;
  const points = new Float32Array(count * 3);
  const cells = new Float64Array(count * 3);
  const vertexOf = new Int32Array(count);
  const table = createHashTable(count);
  let vertices = 0;

  for (let source = 0; source < count; source++) {
    const x = position.getX(source);
    const y = position.getY(source);
    const z = position.getZ(source);
    const cellX = Math.round(x * kWeldPrecision);
    const cellY = Math.round(y * kWeldPrecision);
    const cellZ = Math.round(z * kWeldPrecision);
    let slot = hash(cellX, cellY, cellZ) & (table.length - 1);
    let vertex = table[slot];
    while (
      vertex !== kNone &&
      (
        cells[vertex * 3] !== cellX ||
        cells[(vertex * 3) + 1] !== cellY ||
        cells[(vertex * 3) + 2] !== cellZ
      )
    ) {
      slot = (slot + 1) & (table.length - 1);
      vertex = table[slot];
    }

    if (vertex === kNone) {
      vertex = vertices++;
      table[slot] = vertex;
      cells.set([cellX, cellY, cellZ], vertex * 3);
      points.set([x, y, z], vertex * 3);
    }
    vertexOf[source] = vertex;
  }

  return {
    points: points.slice(0, vertices * 3),
    vertexOf
  };
}

function createHashTable(
  entries: number
): Int32Array {
  return new Int32Array(
    THREE.MathUtils.ceilPowerOfTwo(Math.max(entries, 1) * 2)
  ).fill(kNone);
}

function hash(
  x: number,
  y: number,
  z: number
): number {
  const mixed = Math.imul(x, kHashX) ^ Math.imul(y, kHashY) ^ Math.imul(z, kHashZ);

  return mixed ^ (mixed >>> 15);
}
