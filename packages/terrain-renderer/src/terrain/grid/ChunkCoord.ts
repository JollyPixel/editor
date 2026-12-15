// CONSTANTS
export const CHUNK_SAMPLES = 64;

export type ChunkKey = `${number},${number}`;

export interface SamplePoint {
  readonly x: number;
  readonly z: number;
}

export class ChunkCoord {
  readonly x: number;
  readonly z: number;

  #originSample: SamplePoint | null = null;

  static containing(
    sampleX: number,
    sampleZ: number
  ): ChunkCoord {
    return new ChunkCoord(
      Math.floor(sampleX / CHUNK_SAMPLES),
      Math.floor(sampleZ / CHUNK_SAMPLES)
    );
  }

  constructor(
    x: number,
    z: number
  ) {
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(z)) {
      throw new RangeError(`Chunk coordinates must be integers, got (${x}, ${z}).`);
    }

    this.x = x;
    this.z = z;
  }

  get key(): ChunkKey {
    return `${this.x},${this.z}`;
  }

  get originSample(): SamplePoint {
    this.#originSample ??= Object.freeze({
      x: this.x * CHUNK_SAMPLES,
      z: this.z * CHUNK_SAMPLES
    });

    return this.#originSample;
  }

  neighbours(): ChunkCoord[] {
    return [
      new ChunkCoord(this.x - 1, this.z),
      new ChunkCoord(this.x + 1, this.z),
      new ChunkCoord(this.x, this.z - 1),
      new ChunkCoord(this.x, this.z + 1)
    ];
  }

  squaredDistanceTo(
    other: ChunkCoord
  ): number {
    return (other.x - this.x) ** 2 + (other.z - this.z) ** 2;
  }

  reaches(
    other: ChunkCoord,
    radius: number
  ): boolean {
    return this.squaredDistanceTo(other) <= radius * radius;
  }

  ringDistanceTo(
    other: ChunkCoord
  ): number {
    return Math.max(Math.abs(other.x - this.x), Math.abs(other.z - this.z));
  }

  * ring(
    radius: number
  ): IterableIterator<ChunkCoord> {
    for (let z = this.z - radius; z <= this.z + radius; z++) {
      for (let x = this.x - radius; x <= this.x + radius; x++) {
        const coord = new ChunkCoord(x, z);
        if (this.ringDistanceTo(coord) === radius) {
          yield coord;
        }
      }
    }
  }

  equals(
    other: ChunkCoord
  ): boolean {
    return this.x === other.x && this.z === other.z;
  }
}
