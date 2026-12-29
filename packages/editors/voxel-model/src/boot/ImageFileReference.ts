// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import type { AssetLease } from "@jolly-pixel/asset-server/client";
import {
  decodeTexture,
  type TextureDocument
} from "@jolly-pixel/asset.scene/contract";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  ReferenceLease,
  ReferenceLeaseEvents,
  ReferencePicture
} from "../features/reference/ReferenceImages.ts";

export interface ImageFileLease extends Pick<AssetLease<unknown>, "ready" | "release"> {
  readonly document: Pick<TextureDocument, "bytes" | "subscribe">;
}

export interface ImageFileReferenceOptions {
  decode?: typeof decodeTexture;
}

export class ImageFileReference extends Emitter<ReferenceLeaseEvents> implements ReferenceLease {
  #lease: ImageFileLease;
  #decode: typeof decodeTexture;
  #picture: ReferencePicture | null = null;
  #problem: string | null = null;
  #revision = 0;
  #released = false;
  #unsubscribe: () => void = () => undefined;

  constructor(
    lease: ImageFileLease,
    options: ImageFileReferenceOptions = {}
  ) {
    super();
    this.#lease = lease;
    this.#decode = options.decode ?? decodeTexture;
    lease.ready.then(() => {
      if (!this.#released) {
        this.#unsubscribe = lease.document.subscribe("reset", () => void this.#load());
        void this.#load();
      }
    }, (error: unknown) => this.#fail(error));
  }

  get picture(): ReferencePicture | null {
    return this.#picture;
  }

  get problem(): string | null {
    return this.#problem;
  }

  release(): void {
    this.#released = true;
    this.#revision++;
    this.#unsubscribe();
    this.#picture?.map.dispose();
    this.#lease.release();
    this.removeAllListeners();
  }

  async #load(): Promise<void> {
    const revision = ++this.#revision;
    const { bytes } = this.#lease.document;
    if (bytes === null) {
      this.#fail(new Error("The image is empty."));

      return;
    }

    try {
      const map = await this.#decode(bytes);
      if (revision !== this.#revision) {
        map.dispose();

        return;
      }

      const previous = this.#picture;
      this.#picture = {
        map,
        aspect: map.image.width / map.image.height
      };
      this.#problem = null;
      this.emit("change");
      previous?.map.dispose();
    }
    catch (error) {
      if (revision === this.#revision) {
        this.#fail(error);
      }
    }
  }

  #fail(
    error: unknown
  ): void {
    this.#problem = errorMessage(error);
    this.emit("change");
  }
}
