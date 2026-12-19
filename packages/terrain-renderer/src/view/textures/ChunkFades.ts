// Import Internal Dependencies
import type {
  ChunkCoord,
  ChunkKey
} from "../../terrain/grid/ChunkCoord.ts";
import type { ChunkTextureStore } from "./ChunkTextureStore.ts";

// CONSTANTS
const kFadeMilliseconds = 500;

interface ChunkFade {
  readonly coord: ChunkCoord;
  readonly start: number;
}

export class ChunkFades {
  #textures: Pick<ChunkTextureStore, "fade">;
  #fading = new Map<ChunkKey, ChunkFade>();

  constructor(
    textures: Pick<ChunkTextureStore, "fade">
  ) {
    this.#textures = textures;
  }

  get active(): boolean {
    return this.#fading.size > 0;
  }

  start(
    coord: ChunkCoord,
    now: number
  ): void {
    this.#textures.fade(coord, 0);
    this.#fading.set(coord.key, { coord, start: now });
  }

  finish(
    coord: ChunkCoord
  ): void {
    this.#textures.fade(coord, 1);
    this.#fading.delete(coord.key);
  }

  advance(
    now: number
  ): void {
    for (const [key, { coord, start }] of this.#fading) {
      const amount = (now - start) / kFadeMilliseconds;
      this.#textures.fade(coord, amount);
      if (amount >= 1) {
        this.#fading.delete(key);
      }
    }
  }

  clear(): void {
    for (const { coord } of this.#fading.values()) {
      this.finish(coord);
    }
  }
}
