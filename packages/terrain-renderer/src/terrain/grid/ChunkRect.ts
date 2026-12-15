// Import Internal Dependencies
import {
  ChunkCoord,
  type SamplePoint
} from "./ChunkCoord.ts";

export interface ChunkRectData {
  readonly x: number;
  readonly z: number;
  readonly columns: number;
  readonly rows: number;
}

export class ChunkRect implements ChunkRectData {
  readonly x: number;
  readonly z: number;
  readonly columns: number;
  readonly rows: number;

  static around(
    coords: Iterable<ChunkCoord>
  ): ChunkRect {
    const chunks = [...coords];
    const xs = chunks.map(({ x }) => x);
    const zs = chunks.map(({ z }) => z);
    const x = Math.min(...xs);
    const z = Math.min(...zs);

    return new ChunkRect({
      x,
      z,
      columns: Math.max(...xs) - x + 1,
      rows: Math.max(...zs) - z + 1
    });
  }

  constructor(
    { x, z, columns, rows }: ChunkRectData
  ) {
    this.x = x;
    this.z = z;
    this.columns = columns;
    this.rows = rows;
  }

  get centre(): ChunkCoord {
    return new ChunkCoord(
      this.x + Math.floor((this.columns - 1) / 2),
      this.z + Math.floor((this.rows - 1) / 2)
    );
  }

  offsetTo(
    coord: ChunkCoord,
    resolution: number
  ): SamplePoint {
    return {
      x: (coord.x - this.x) * resolution,
      z: (coord.z - this.z) * resolution
    };
  }

  coords(): ChunkCoord[] {
    return Array.from(
      { length: this.columns * this.rows },
      (_, index) => new ChunkCoord(
        this.x + index % this.columns,
        this.z + Math.floor(index / this.columns)
      )
    );
  }
}
