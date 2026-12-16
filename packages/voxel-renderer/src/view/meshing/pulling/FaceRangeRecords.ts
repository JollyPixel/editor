// Import Third-party Dependencies
import { IndirectStorageBufferAttribute } from "three/webgpu";

// Import Internal Dependencies
import {
  FACE_RANGE_RECORD_COUNT,
  type FaceDirectionRanges
} from "./FaceDirectionRanges.ts";

// CONSTANTS
const kInitialSlots = 256;
const kRecordWords = 5;
const kQuadIndexCount = 6;
const kSlotWords = FACE_RANGE_RECORD_COUNT * kRecordWords;
const kRecordBytes = kRecordWords * Uint32Array.BYTES_PER_ELEMENT;
const kSlotBytes = kSlotWords * Uint32Array.BYTES_PER_ELEMENT;

export class FaceRangeRecords {
  #attribute: IndirectStorageBufferAttribute;
  #singleDrawMaxFaces = 0;
  #free: number[] = [];
  #used = 0;

  constructor(
    slots = kInitialSlots
  ) {
    this.#attribute = createAttribute(new Uint32Array(slots * kSlotWords));
  }

  get attribute(): IndirectStorageBufferAttribute {
    return this.#attribute;
  }

  get singleDrawMaxFaces(): number {
    return this.#singleDrawMaxFaces;
  }

  set singleDrawMaxFaces(
    value: number
  ) {
    this.#singleDrawMaxFaces = Number.isFinite(value) ?
      Math.max(0, Math.floor(value)) :
      0;
  }

  allocate(
    ranges: FaceDirectionRanges
  ): number {
    const slot = this.#free.pop() ?? this.#used++;
    if ((slot + 1) * kSlotWords > this.#attribute.array.length) {
      this.#grow();
    }

    const start = slot * kSlotWords;
    const array = this.#attribute.array;
    for (let record = 0; record < FACE_RANGE_RECORD_COUNT; record++) {
      const offset = start + (record * kRecordWords);
      array[offset] = kQuadIndexCount;
      array[offset + 1] = ranges.faces(record);
      array[offset + 2] = 0;
      array[offset + 3] = 0;
      array[offset + 4] = ranges.firstFace(record);
    }
    this.#attribute.addUpdateRange(start, kSlotWords);
    this.#attribute.needsUpdate = true;

    return slot;
  }

  byteOffset(
    slot: number,
    record: number
  ): number {
    return (slot * kSlotBytes) + (record * kRecordBytes);
  }

  release(
    slot: number
  ): void {
    this.#free.push(slot);
  }

  dispose(): void {
    this.#attribute.dispose();
  }

  #grow(): void {
    const array = new Uint32Array(this.#attribute.array.length * 2);
    array.set(this.#attribute.array);
    this.#attribute.dispose();
    this.#attribute = createAttribute(array);
  }
}

function createAttribute(
  array: Uint32Array
): IndirectStorageBufferAttribute {
  return new IndirectStorageBufferAttribute(array, kRecordWords);
}
