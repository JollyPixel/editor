// Import Internal Dependencies
import { FACE } from "../../../document/geometry/faceDirection.ts";

// CONSTANTS
export const FACE_DIRECTION_OTHER = 6;
export const FACE_DIRECTION_COUNT = 7;
const kRangeOrder: readonly number[] = [
  FACE.PosX,
  FACE.NegX,
  FACE.PosY,
  FACE.NegY,
  FACE.PosZ,
  FACE_DIRECTION_OTHER,
  FACE.NegZ
];
const kBoundaryCount = kRangeOrder.length + 1;
const kRecordSpans: [first: number, last: number][] = [];
const kAxisRecords: readonly Readonly<Record<FaceSide, number>>[] = [
  {
    positive: defineRecord(FACE.PosX, FACE.PosX),
    negative: defineRecord(FACE.NegX, FACE.NegX),
    both: defineRecord(FACE.PosX, FACE.NegX)
  },
  {
    positive: defineRecord(FACE.PosY, FACE.PosY),
    negative: defineRecord(FACE.NegY, FACE.NegY),
    both: defineRecord(FACE.PosY, FACE.NegY)
  },
  {
    positive: defineRecord(FACE.PosZ, FACE_DIRECTION_OTHER),
    negative: defineRecord(FACE_DIRECTION_OTHER, FACE.NegZ),
    both: defineRecord(FACE.PosZ, FACE.NegZ)
  }
];
const kAllRecord = defineRecord(FACE.PosX, FACE.NegZ);
export const FACE_RANGE_RECORD_COUNT = kRecordSpans.length;

export type FaceDirection = FACE | typeof FACE_DIRECTION_OTHER;
export type FaceSide = "positive" | "negative" | "both";
export type FaceSides = [x: FaceSide, y: FaceSide, z: FaceSide];

export class FaceDirectionRanges {
  static fromCounts(
    counts: ArrayLike<number>
  ): FaceDirectionRanges {
    if (counts.length !== FACE_DIRECTION_COUNT) {
      throw new RangeError(
        `FaceDirectionRanges: expected ${FACE_DIRECTION_COUNT} counts, received ${counts.length}.`
      );
    }

    const boundaries = new Uint32Array(kBoundaryCount);
    kRangeOrder.forEach((direction, range) => {
      boundaries[range + 1] = boundaries[range] + counts[direction];
    });

    return new FaceDirectionRanges(boundaries);
  }

  static sum(
    parts: Iterable<FaceDirectionRanges>
  ): FaceDirectionRanges {
    const boundaries = new Uint32Array(kBoundaryCount);
    for (const part of parts) {
      part.#boundaries.forEach((boundary, range) => {
        boundaries[range] += boundary;
      });
    }

    return new FaceDirectionRanges(boundaries);
  }

  #boundaries: Uint32Array<ArrayBuffer>;

  constructor(
    boundaries: ArrayLike<number>
  ) {
    if (boundaries.length !== kBoundaryCount || boundaries[0] !== 0) {
      throw new RangeError(
        `FaceDirectionRanges: expected ${kBoundaryCount} boundaries starting at 0.`
      );
    }
    for (let range = 1; range < kBoundaryCount; range++) {
      if (boundaries[range] < boundaries[range - 1]) {
        throw new RangeError("FaceDirectionRanges: boundaries must not decrease.");
      }
    }

    this.#boundaries = Uint32Array.from(boundaries);
  }

  get faceCount(): number {
    return this.#boundaries[kBoundaryCount - 1];
  }

  rangeStart(
    direction: number
  ): number {
    return this.#boundaries[kRangeOrder.indexOf(direction)];
  }

  firstFace(
    record: number
  ): number {
    return this.#boundaries[kRecordSpans[record][0]];
  }

  faces(
    record: number
  ): number {
    const [first, last] = kRecordSpans[record];

    return this.#boundaries[last + 1] - this.#boundaries[first];
  }

  toArray(): Uint32Array<ArrayBuffer> {
    return this.#boundaries.slice();
  }

  selectFacing(
    sides: Readonly<FaceSides>,
    records: number[]
  ): void {
    records.length = 0;
    if (sides.every((side) => side === "both")) {
      this.#push(kAllRecord, records);

      return;
    }

    sides.forEach((side, axis) => {
      this.#push(kAxisRecords[axis][side], records);
    });
  }

  #push(
    record: number,
    records: number[]
  ): void {
    if (this.faces(record) > 0) {
      records.push(record);
    }
  }
}

function defineRecord(
  first: FaceDirection,
  last: FaceDirection
): number {
  return kRecordSpans.push([
    kRangeOrder.indexOf(first),
    kRangeOrder.indexOf(last)
  ]) - 1;
}
