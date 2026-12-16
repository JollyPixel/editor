// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { InspectedChunkBounds } from "./types.ts";

// CONSTANTS
const kRenderOrder = 999;
const kInitialCapacity = 8;
const kCorners = 8;
const kEdges = [
  0, 1, 1, 3, 3, 2, 2, 0,
  4, 5, 5, 7, 7, 6, 6, 4,
  0, 4, 1, 5, 2, 6, 3, 7
];

interface ChunkOutline {
  key: string;
  bounds: InspectedChunkBounds;
}

export class ChunkOutlines {
  readonly lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  readonly #palette: readonly THREE.Color[];
  readonly #slots = new Map<string, number>();
  readonly #outlines: ChunkOutline[] = [];
  #capacity = kInitialCapacity;

  constructor(
    palette: readonly THREE.Color[]
  ) {
    this.#palette = palette;
    this.lines = new THREE.LineSegments(
      createGeometry(this.#capacity),
      new THREE.LineBasicMaterial({
        vertexColors: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false
      })
    );
    this.lines.frustumCulled = false;
    this.lines.renderOrder = kRenderOrder;
    this.lines.raycast = () => undefined;
    this.#showWritten();
  }

  set(
    key: string,
    bounds: InspectedChunkBounds
  ): void {
    const slot = this.#slots.get(key) ?? this.#outlines.length;
    this.#slots.set(key, slot);
    this.#outlines[slot] = { key, bounds };

    if (slot < this.#capacity) {
      this.#write(slot);
    }
    else {
      this.#grow();
    }
    this.#showWritten();
  }

  delete(
    key: string
  ): void {
    const slot = this.#slots.get(key);
    const last = this.#outlines.at(-1);
    if (slot === undefined || last === undefined) {
      return;
    }

    this.#outlines.pop();
    this.#slots.delete(key);
    if (last.key !== key) {
      this.#outlines[slot] = last;
      this.#slots.set(last.key, slot);
      this.#write(slot);
    }
    this.#showWritten();
  }

  clear(): void {
    this.#slots.clear();
    this.#outlines.length = 0;
    this.#showWritten();
  }

  dispose(): void {
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
    this.lines.material.dispose();
  }

  #grow(): void {
    this.#capacity *= 2;
    this.lines.geometry.dispose();
    this.lines.geometry = createGeometry(this.#capacity);
    for (const slot of this.#outlines.keys()) {
      this.#write(slot);
    }
  }

  #showWritten(): void {
    const count = this.#outlines.length;
    this.lines.geometry.setDrawRange(0, count * kEdges.length);
    this.lines.visible = count > 0;
  }

  #write(
    slot: number
  ): void {
    const { origin, size } = this.#outlines[slot].bounds;
    const { geometry } = this.lines;
    const positions = geometry.getAttribute("position");
    const colors = geometry.getAttribute("color");
    const level = Math.floor(origin.y / size);

    for (let corner = 0; corner < kCorners; corner++) {
      const index = (slot * kCorners) + corner;
      const top = corner >> 2;
      positions.setXYZ(
        index,
        origin.x + ((corner & 1) * size),
        origin.y + (top * size),
        origin.z + (((corner >> 1) & 1) * size)
      );
      const color = this.#palette[
        THREE.MathUtils.euclideanModulo(level + top, this.#palette.length)
      ];
      colors.setXYZ(index, color.r, color.g, color.b);
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
  }
}

function createGeometry(
  capacity: number
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const name of ["position", "color"]) {
    const attribute = new THREE.BufferAttribute(
      new Float32Array(capacity * kCorners * 3),
      3
    );
    geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
  }

  const indices = new Uint32Array(capacity * kEdges.length);
  for (let index = 0; index < indices.length; index++) {
    const slot = Math.floor(index / kEdges.length);
    indices[index] = (slot * kCorners) + kEdges[index % kEdges.length];
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  return geometry;
}
