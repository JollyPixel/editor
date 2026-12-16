// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ChunkOutlines } from "./ChunkOutlines.ts";
import type {
  ChunkInspectorView,
  InspectedChunkEntry
} from "./types.ts";

// CONSTANTS
const kLevelColors = [
  new THREE.Color(0x008DB5),
  new THREE.Color(0xF07824),
  new THREE.Color(0x9659D8),
  new THREE.Color(0x11956D)
];

export interface ChunkBoundsViewOptions {
  parent: THREE.Object3D;
  chunks: Iterable<InspectedChunkEntry>;
  enabled?: boolean;
  color?: THREE.ColorRepresentation;
}

export class ChunkBoundsView implements ChunkInspectorView {
  #parent: THREE.Object3D;
  #chunks: Iterable<InspectedChunkEntry>;
  #palette: readonly THREE.Color[];
  #outlines: ChunkOutlines | null = null;

  constructor(
    options: ChunkBoundsViewOptions
  ) {
    const {
      parent,
      chunks,
      enabled = false,
      color
    } = options;

    this.#parent = parent;
    this.#chunks = chunks;
    this.#palette = color === undefined ?
      kLevelColors :
      [new THREE.Color(color)];
    this.enabled = enabled;
  }

  get enabled(): boolean {
    return this.#outlines !== null;
  }

  set enabled(value: boolean) {
    if (value === this.enabled) {
      return;
    }

    if (!value) {
      this.dispose();

      return;
    }

    this.#outlines = new ChunkOutlines(this.#palette);
    this.#outlines.lines.name = "VoxelInspector:chunkBounds";
    this.#parent.add(this.#outlines.lines);
    for (const entry of this.#chunks) {
      this.refresh(entry);
    }
  }

  refresh(
    entry: InspectedChunkEntry
  ): void {
    if (!entry.bounds || entry.culled) {
      this.release(entry.key);

      return;
    }

    this.#outlines?.set(entry.key, entry.bounds);
  }

  release(
    key: string
  ): void {
    this.#outlines?.delete(key);
  }

  clear(): void {
    this.#outlines?.clear();
  }

  dispose(): void {
    this.#outlines?.dispose();
    this.#outlines = null;
  }
}
