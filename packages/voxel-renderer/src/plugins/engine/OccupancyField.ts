// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { VoxelLayer } from "../../document/world/VoxelLayer.ts";
import type { VoxelChunk } from "../../document/world/storage/VoxelChunk.ts";

// CONSTANTS
const kMaxSize = 4096;
const kMaxSlices = 4;

interface ChunkSlice {
  chunk: VoxelChunk;
  row: number | null;
  x: number;
  z: number;
}

class LayerStamp {
  #layer: VoxelLayer;
  #revision: number;
  #x: number;
  #y: number;
  #z: number;

  constructor(
    layer: VoxelLayer
  ) {
    const { x, y, z } = layer.position;
    this.#layer = layer;
    this.#revision = layer.revision;
    this.#x = x;
    this.#y = y;
    this.#z = z;
  }

  matches(
    layer: VoxelLayer
  ): boolean {
    const { x, y, z } = layer.position;

    return this.#layer === layer &&
      this.#revision === layer.revision &&
      this.#x === x &&
      this.#y === y &&
      this.#z === z;
  }
}

export class OccupancyField {
  #stamps: LayerStamp[] = [];
  #slices = new Map<number | null, Systems.ScalarField | null>();

  footprint(
    layers: readonly VoxelLayer[]
  ): Systems.ScalarField | null {
    return this.#read(layers, null);
  }

  slice(
    layers: readonly VoxelLayer[],
    height: number
  ): Systems.ScalarField | null {
    return this.#read(layers, Math.floor(height));
  }

  #read(
    layers: readonly VoxelLayer[],
    y: number | null
  ): Systems.ScalarField | null {
    if (
      layers.length !== this.#stamps.length ||
      !layers.every((layer, index) => this.#stamps[index].matches(layer))
    ) {
      this.#slices.clear();
      this.#stamps = layers.map((layer) => new LayerStamp(layer));
    }

    let field = this.#slices.get(y);
    if (field === undefined) {
      field = this.#project(layers, y);
      if (this.#slices.size === kMaxSlices) {
        const [oldest] = this.#slices.keys();
        this.#slices.delete(oldest);
      }
      this.#slices.set(y, field);
    }

    return field;
  }

  #project(
    layers: readonly VoxelLayer[],
    y: number | null
  ): Systems.ScalarField | null {
    const slices: ChunkSlice[] = [];
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const layer of layers) {
      for (const chunk of layer.chunks()) {
        const bounds = chunk.contentBounds();
        const row = y === null ? null : y - layer.position.y - (chunk.cy * chunk.size);
        if (
          bounds === null ||
          (row !== null && (row < bounds.minY || row > bounds.maxY))
        ) {
          continue;
        }

        const x = layer.position.x + (chunk.cx * chunk.size);
        const z = layer.position.z + (chunk.cz * chunk.size);
        minX = Math.min(minX, x + bounds.minX);
        minZ = Math.min(minZ, z + bounds.minZ);
        maxX = Math.max(maxX, x + bounds.maxX);
        maxZ = Math.max(maxZ, z + bounds.maxZ);
        slices.push({
          chunk,
          row,
          x,
          z
        });
      }
    }

    const originX = minX - 1;
    const originZ = minZ - 1;
    const width = maxX - originX + 2;
    const height = maxZ - originZ + 2;
    if (slices.length === 0 || width > kMaxSize || height > kMaxSize) {
      return null;
    }

    const data = new Uint8Array(width * height);
    for (const { chunk, row, x, z } of slices) {
      const { shift, mask } = chunk;
      const { keys, capacity } = chunk.store;
      const start = ((z - originZ) * width) + x - originX;
      for (let slot = 0; slot < capacity; slot++) {
        const key = keys[slot];
        if (key >= 0 && (row === null || ((key >> shift) & mask) === row)) {
          data[start + ((key >> (shift * 2)) * width) + (key & mask)] = 255;
        }
      }
    }

    return data.includes(255) ? {
      data,
      width,
      height,
      originX,
      originZ,
      sizeX: width,
      sizeZ: height
    } : null;
  }
}
