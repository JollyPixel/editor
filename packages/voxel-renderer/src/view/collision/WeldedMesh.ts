// Import Third-party Dependencies
import type { TrimeshShape } from "@jolly-pixel/physics";

// Import Internal Dependencies
import type { Vec3 } from "../../document/geometry/faceDirection.ts";

// CONSTANTS
const kMaxPrecision = 1024;

export class WeldedMesh {
  #vertices: number[] = [];
  #indices: number[] = [];
  #lookup = new Map<number, number>();
  #ids: number[] = [];
  #precision: number;
  #stride: number;

  constructor(
    extent: number
  ) {
    this.#precision = Math.min(
      kMaxPrecision,
      Math.floor(Math.cbrt(Number.MAX_SAFE_INTEGER) / (extent + 1))
    );
    this.#stride = (extent * this.#precision) + 1;
  }

  get empty(): boolean {
    return this.#indices.length === 0;
  }

  addPolygon(
    origin: Readonly<Vec3>,
    polygon: readonly Readonly<Vec3>[]
  ): void {
    const ids = this.#ids;
    ids.length = 0;
    for (const vertex of polygon) {
      ids.push(this.#weld(
        origin[0] + vertex[0],
        origin[1] + vertex[1],
        origin[2] + vertex[2]
      ));
    }

    const first = ids[0];
    for (let index = 1; index < ids.length - 1; index++) {
      const second = ids[index];
      const third = ids[index + 1];
      if (first !== second && second !== third && first !== third) {
        this.#indices.push(first, second, third);
      }
    }
  }

  toTrimesh(
    scale: Readonly<Vec3>
  ): TrimeshShape {
    const indices = new Uint32Array(this.#indices);
    if (scale[0] * scale[1] * scale[2] < 0) {
      for (let index = 0; index < indices.length; index += 3) {
        const second = indices[index + 1];
        indices[index + 1] = indices[index + 2];
        indices[index + 2] = second;
      }
    }

    return {
      type: "trimesh",
      vertices: Float32Array.from(
        this.#vertices,
        (value, index) => value * scale[index % 3]
      ),
      indices
    };
  }

  #weld(
    x: number,
    y: number,
    z: number
  ): number {
    const precision = this.#precision;
    const stride = this.#stride;
    const key = Math.round(x * precision) +
      (stride * (Math.round(y * precision) + (stride * Math.round(z * precision))));
    let id = this.#lookup.get(key);
    if (id === undefined) {
      id = this.#vertices.length / 3;
      this.#vertices.push(x, y, z);
      this.#lookup.set(key, id);
    }

    return id;
  }
}
