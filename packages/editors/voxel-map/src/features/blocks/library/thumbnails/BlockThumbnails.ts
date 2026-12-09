// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { BlockRenderSources } from "../../rendering/BlockRenderSources.ts";
import {
  ThumbnailKeys,
  type ThumbnailSubject
} from "./ThumbnailKeys.ts";

// CONSTANTS
const kMemoryLimit = 256;
const kBrowserCodec: ThumbnailCodec = {
  decode: (image) => createImageBitmap(image),
  encode: (image) => {
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext("2d")?.putImageData(image, 0, 0);

    return canvas.convertToBlob({ type: "image/png" });
  }
};

export type BlockThumbnailsEvents = {
  loaded: () => void;
};

export interface ThumbnailStore {
  read(keys: readonly string[]): Promise<Map<string, Blob>>;
  write(key: string, image: Blob): Promise<void>;
}

export interface ThumbnailCodec {
  encode(image: ImageData): Promise<Blob>;
  decode(image: ImageData | Blob): Promise<ImageBitmap>;
}

export interface BlockThumbnailsOptions {
  sources: BlockRenderSources;
  store: ThumbnailStore;
  codec?: ThumbnailCodec;
}

export class BlockThumbnails extends Emitter<BlockThumbnailsEvents> {
  readonly #keys: ThumbnailKeys;
  readonly #store: ThumbnailStore;
  readonly #codec: ThumbnailCodec;
  readonly #stopResolving: () => void;
  readonly #images = new Map<string, ImageBitmap>();
  readonly #reads = new Set<string>();
  #disposed = false;

  constructor(
    options: BlockThumbnailsOptions
  ) {
    super();
    this.#keys = new ThumbnailKeys(options.sources);
    this.#store = options.store;
    this.#codec = options.codec ?? kBrowserCodec;
    this.#stopResolving = this.#keys.subscribe(
      "resolved",
      (key) => this.#fetch(key)
    );
  }

  find(
    subject: ThumbnailSubject
  ): ImageBitmap | undefined {
    const key = this.#keys.peek(subject);
    const image = key === undefined ? undefined : this.#images.get(key);
    if (key !== undefined && image !== undefined) {
      this.#images.delete(key);
      this.#images.set(key, image);
    }

    return image;
  }

  preload(
    subjects: Iterable<ThumbnailSubject>
  ): void {
    for (const subject of subjects) {
      this.#keys.peek(subject);
    }
  }

  remember(
    subject: ThumbnailSubject,
    image: ImageData
  ): void {
    const key = this.#keys.peek(subject);
    if (key === undefined) {
      return;
    }

    this.#codec.decode(image).then(
      (bitmap) => this.#keep(key, bitmap),
      () => void 0
    );
    this.#codec.encode(image)
      .then((blob) => this.#store.write(key, blob))
      .catch(() => void 0);
  }

  dispose(): void {
    this.#disposed = true;
    this.#stopResolving();
    for (const image of this.#images.values()) {
      image.close();
    }
    this.#images.clear();
    this.#reads.clear();
  }

  #fetch(
    key: string
  ): void {
    if (this.#disposed) {
      return;
    }
    if (this.#images.has(key)) {
      this.emit("loaded");

      return;
    }

    if (this.#reads.size === 0) {
      queueMicrotask(() => void this.#read());
    }
    this.#reads.add(key);
  }

  async #read(): Promise<void> {
    const keys = [...this.#reads];
    this.#reads.clear();
    if (keys.length === 0) {
      return;
    }

    const blobs = await this.#store.read(keys).catch(() => new Map<string, Blob>());
    const decoded = await Promise.all(
      Array.from(blobs, async([key, blob]) => {
        const bitmap = await this.#codec.decode(blob).catch(() => null);
        if (bitmap === null || this.#images.has(key)) {
          bitmap?.close();

          return false;
        }
        this.#keep(key, bitmap);

        return true;
      })
    );
    if (!this.#disposed && decoded.includes(true)) {
      this.emit("loaded");
    }
  }

  #keep(
    key: string,
    bitmap: ImageBitmap
  ): void {
    if (this.#disposed) {
      bitmap.close();

      return;
    }

    this.#images.get(key)?.close();
    this.#images.delete(key);
    this.#images.set(key, bitmap);
    for (const [oldest, image] of this.#images) {
      if (this.#images.size <= kMemoryLimit) {
        break;
      }
      image.close();
      this.#images.delete(oldest);
    }
  }
}
