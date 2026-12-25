// Import Node.js Dependencies
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import type { ThumbnailStore } from "../../src/features/blocks/library/thumbnails/BlockThumbnails.ts";

export class FakeStore implements ThumbnailStore {
  readonly images = new Map<string, Blob>();
  readonly reads: string[][] = [];

  async read(
    keys: readonly string[]
  ): Promise<Map<string, Blob>> {
    this.reads.push([...keys]);

    return new Map(
      [...this.images].filter(([key]) => keys.includes(key))
    );
  }

  async write(
    key: string,
    image: Blob
  ): Promise<void> {
    this.images.set(key, image);
  }
}

export async function until(
  condition: () => boolean
): Promise<void> {
  while (!condition()) {
    await setImmediate();
  }
}
