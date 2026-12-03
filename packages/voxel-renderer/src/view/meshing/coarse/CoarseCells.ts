// Import Internal Dependencies
import {
  voxelBlockId,
  VOXEL_ABSENT,
  type PackedVoxel
} from "../../../document/world/storage/packedVoxel.ts";
import { unmarkMerged } from "../../../document/world/storage/mergedVoxel.ts";

export class CoarseCells {
  readonly scale: number;
  readonly volume: number;

  #area: number;
  #filled: Uint16Array;
  #top: Int8Array;
  #surface: Int32Array;
  #columns: Uint8Array;
  #beneath: Uint8Array;

  constructor(
    count: number,
    scale: number
  ) {
    const columns = count * scale * scale;

    this.scale = scale;
    this.volume = scale * scale * scale;
    this.#area = scale * scale;
    this.#filled = new Uint16Array(count);
    this.#top = new Int8Array(count).fill(-1);
    this.#surface = new Int32Array(columns).fill(VOXEL_ABSENT);
    this.#columns = new Uint8Array(columns);
    this.#beneath = new Uint8Array(columns);
  }

  get count(): number {
    return this.#filled.length;
  }

  clear(): void {
    this.#filled.fill(0);
    this.#top.fill(-1);
    this.#surface.fill(VOXEL_ABSENT);
    this.#columns.fill(0);
    this.#beneath.fill(0);
  }

  add(
    cell: number,
    packed: PackedVoxel,
    dx: number,
    dy: number,
    dz: number
  ): void {
    const column = this.#column(cell, dx, dz);
    this.#filled[cell]++;
    this.#columns[column]++;

    const top = this.#top[cell];
    if (dy < top) {
      return;
    }
    if (dy > top) {
      this.#top[cell] = dy;
      const first = cell * this.#area;
      this.#surface.fill(VOXEL_ABSENT, first, first + this.#area);
    }
    this.#surface[column] = unmarkMerged(packed);
  }

  support(
    cell: number,
    dx: number,
    dz: number
  ): void {
    this.#beneath[this.#column(cell, dx, dz)] = 1;
  }

  resolve(
    cell: number,
    above = -1
  ): PackedVoxel {
    if (above >= 0 && this.#sinks(above)) {
      return this.#surfaceVoxel(above);
    }

    const filled = this.#filled[cell];
    if (filled * 2 > this.volume) {
      return this.#surfaceVoxel(cell);
    }
    if (filled < this.scale) {
      return VOXEL_ABSENT;
    }

    const first = cell * this.#area;
    for (let column = first; column < first + this.#area; column++) {
      if (this.#columns[column] === this.scale && this.#beneath[column] === 1) {
        return this.#surfaceVoxel(cell);
      }
    }

    return this.#top[cell] === this.scale - 1 && this.#covers(cell) ?
      this.#surfaceVoxel(cell) :
      VOXEL_ABSENT;
  }

  #sinks(
    cell: number
  ): boolean {
    const top = this.#top[cell];

    return top >= 0 &&
      top < this.scale - 1 &&
      this.#filled[cell] * 2 <= this.volume &&
      this.#covers(cell);
  }

  #covers(
    cell: number
  ): boolean {
    const first = cell * this.#area;
    for (let column = first; column < first + this.#area; column++) {
      if (this.#columns[column] === 0) {
        return false;
      }
    }

    return true;
  }

  #surfaceVoxel(
    cell: number
  ): PackedVoxel {
    const first = cell * this.#area;
    const last = first + this.#area;
    let chosen: PackedVoxel = VOXEL_ABSENT;
    let chosenVotes = 0;
    for (let column = first; column < last; column++) {
      const voxel = this.#surface[column];
      if (voxel === VOXEL_ABSENT) {
        continue;
      }

      const blockId = voxelBlockId(voxel);
      let votes = 0;
      let earlier = false;
      for (let other = first; other < last; other++) {
        const otherVoxel = this.#surface[other];
        if (otherVoxel !== VOXEL_ABSENT && voxelBlockId(otherVoxel) === blockId) {
          votes++;
          earlier ||= other < column;
        }
      }
      if (earlier) {
        continue;
      }

      const wins = votes > chosenVotes ||
        (votes === chosenVotes && blockId < voxelBlockId(chosen));
      if (wins) {
        chosen = voxel;
        chosenVotes = votes;
      }
    }

    return chosen;
  }

  #column(
    cell: number,
    dx: number,
    dz: number
  ): number {
    return (cell * this.#area) + dx + (dz * this.scale);
  }
}
