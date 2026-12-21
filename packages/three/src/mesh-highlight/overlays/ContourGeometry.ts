// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { SilhouetteRings } from "./silhouetteGeometry.ts";

// CONSTANTS
const kDegenerateLength = 1e-12;
const kMinMiterCosine = 0.25;
const kCorners = 4;
const kIndicesPerSegment = kCorners * 6;
const kGrowth = 1.5;

const kBefore = new THREE.Vector3();
const kAfter = new THREE.Vector3();
const kTangent = new THREE.Vector3();
const kOutward = new THREE.Vector3();
const kSide = new THREE.Vector3();
const kTurn = new THREE.Vector3();
const kPoint = new THREE.Vector3();

export interface ContourChain {
  points: THREE.Vector3[];
  outwards: THREE.Vector3[];
  closed: boolean;
}

export type ContourThickness = Pick<
  SilhouetteRings,
  "innerThickness" | "linewidth"
>;

export class ContourGeometry extends THREE.BufferGeometry {
  readonly outerColorStart: number;

  #capacity: number;
  #positions: THREE.BufferAttribute;
  #indices: THREE.BufferAttribute;
  #sections = 0;
  #indexCount = 0;

  constructor(
    chains: readonly ContourChain[],
    rings: SilhouetteRings
  ) {
    super();

    this.#capacity = Math.max(
      Math.ceil(countSections(chains) * kGrowth),
      1
    );
    this.outerColorStart = this.#capacity * kCorners;
    const vertexCount = 2 * this.outerColorStart;
    this.#positions = new THREE.BufferAttribute(
      new Float32Array(vertexCount * 3),
      3
    );
    this.#indices = new THREE.BufferAttribute(
      new Uint32Array(2 * this.#capacity * kIndicesPerSegment),
      1
    );
    const colors = new THREE.BufferAttribute(
      new Float32Array(vertexCount * 3),
      3
    );
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const { r, g, b } = vertex < this.outerColorStart ?
        rings.innerColor :
        rings.color;
      colors.setXYZ(vertex, r, g, b);
    }

    this.setAttribute("position", this.#positions);
    this.setAttribute("color", colors);
    this.setIndex(this.#indices);
    this.write(chains, rings);
  }

  write(
    chains: readonly ContourChain[],
    thickness: ContourThickness
  ): boolean {
    const sections = countSections(chains);
    if (sections > this.#capacity) {
      return false;
    }

    const { innerThickness, linewidth } = thickness;
    this.#sections = sections;
    this.#indexCount = 0;
    if (innerThickness > 0) {
      this.#pushIndices(chains, 0);
    }
    this.#pushIndices(chains, this.outerColorStart);

    let section = 0;
    for (const chain of chains) {
      for (let index = 0; index < chain.points.length; index++) {
        miterSection(chain, index);
        this.#writeSection(section, kPoint, 0, innerThickness);
        this.#writeSection(
          this.#capacity + section,
          kPoint,
          innerThickness,
          linewidth
        );
        section++;
      }
    }

    this.setDrawRange(0, this.#indexCount);
    this.boundingBox = null;
    this.boundingSphere = null;
    this.#upload();

    return true;
  }

  override computeBoundingBox(): void {
    this.boundingBox ??= new THREE.Box3();
    this.boundingBox.makeEmpty();
    const { array } = this.#positions;
    const vertices = this.#sections * kCorners;
    for (const first of [0, this.outerColorStart]) {
      for (let vertex = first; vertex < first + vertices; vertex++) {
        this.boundingBox.expandByPoint(kPoint.fromArray(array, vertex * 3));
      }
    }
  }

  override computeBoundingSphere(): void {
    if (this.boundingBox === null) {
      this.computeBoundingBox();
    }
    this.boundingSphere ??= new THREE.Sphere();
    this.boundingBox?.getBoundingSphere(this.boundingSphere);
  }

  #writeSection(
    section: number,
    point: THREE.Vector3,
    offset: number,
    thickness: number
  ): void {
    const { array } = this.#positions;
    const half = thickness / 2;
    let at = section * kCorners * 3;
    for (let corner = 0; corner < kCorners; corner++) {
      const along = corner === 1 || corner === 2 ? offset + thickness : offset;
      const across = corner < 2 ? -half : half;
      array[at++] = point.x + (kOutward.x * along) + (kSide.x * across);
      array[at++] = point.y + (kOutward.y * along) + (kSide.y * across);
      array[at++] = point.z + (kOutward.z * along) + (kSide.z * across);
    }
  }

  #pushIndices(
    chains: readonly ContourChain[],
    firstVertex: number
  ): void {
    let first = firstVertex;
    for (const { points, outwards, closed } of chains) {
      for (let segment = 0; segment < outwards.length; segment++) {
        const start = first + (segment * kCorners);
        const end = first + (((segment + 1) % points.length) * kCorners);
        for (let corner = 0; corner < kCorners; corner++) {
          const next = (corner + 1) % kCorners;
          this.#pushTriangle(start + corner, start + next, end + next);
          this.#pushTriangle(start + corner, end + next, end + corner);
        }
      }
      if (!closed) {
        const last = first + ((points.length - 1) * kCorners);
        this.#pushTriangle(first, first + 2, first + 1);
        this.#pushTriangle(first, first + 3, first + 2);
        this.#pushTriangle(last, last + 1, last + 2);
        this.#pushTriangle(last, last + 2, last + 3);
      }
      first += points.length * kCorners;
    }
  }

  #pushTriangle(
    a: number,
    b: number,
    c: number
  ): void {
    const { array } = this.#indices;
    array[this.#indexCount++] = a;
    array[this.#indexCount++] = b;
    array[this.#indexCount++] = c;
  }

  #upload(): void {
    const written = this.#sections * kCorners * 3;
    this.#positions.clearUpdateRanges();
    this.#positions.addUpdateRange(0, written);
    this.#positions.addUpdateRange(this.outerColorStart * 3, written);
    this.#positions.needsUpdate = true;
    this.#indices.clearUpdateRanges();
    this.#indices.addUpdateRange(0, this.#indexCount);
    this.#indices.needsUpdate = true;
  }
}

function countSections(
  chains: readonly ContourChain[]
): number {
  return chains.reduce((count, { points }) => count + points.length, 0);
}

function miterSection(
  chain: ContourChain,
  index: number
): void {
  const { points, outwards, closed } = chain;
  const count = outwards.length;
  const before = closed || index > 0 ? (index + count - 1) % count : index;
  const after = index < count ? index : before;
  segmentDirection(points, before, kBefore);
  segmentDirection(points, after, kAfter);

  kTangent.addVectors(kBefore, kAfter);
  if (kTangent.lengthSq() <= kDegenerateLength) {
    kTangent.copy(kAfter);
  }
  kTangent.normalize();

  kOutward.addVectors(outwards[before], outwards[after]);
  kOutward.addScaledVector(kTangent, -kOutward.dot(kTangent));
  if (kOutward.lengthSq() <= kDegenerateLength) {
    kOutward.copy(outwards[after]);
  }
  kOutward.normalize();
  kSide.crossVectors(kTangent, kOutward);

  kTurn.subVectors(kAfter, kBefore);
  if (kTurn.lengthSq() > kDegenerateLength) {
    kTurn.normalize();
    const stretch =
      (1 / Math.max(kBefore.dot(kTangent), kMinMiterCosine)) - 1;
    kOutward.addScaledVector(kTurn, kOutward.dot(kTurn) * stretch);
    kSide.addScaledVector(kTurn, kSide.dot(kTurn) * stretch);
  }
  kPoint.copy(points[index]);
}

function segmentDirection(
  points: readonly THREE.Vector3[],
  segment: number,
  target: THREE.Vector3
): void {
  target
    .subVectors(points[(segment + 1) % points.length], points[segment])
    .normalize();
}
