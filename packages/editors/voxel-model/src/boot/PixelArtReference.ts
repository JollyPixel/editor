// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import { pixelModelTexture } from "@jolly-pixel/asset.voxel-model/runtime";
import type { AssetLease } from "@jolly-pixel/asset-server/client";
import type { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  ReferenceLease,
  ReferenceLeaseEvents,
  ReferencePicture
} from "../features/reference/ReferenceImages.ts";
import { combineReleases } from "../shared/combineReleases.ts";

export class PixelArtReference extends Emitter<ReferenceLeaseEvents> implements ReferenceLease {
  #lease: Pick<AssetLease<PixelDocument>, "document" | "ready" | "release">;
  #picture: ReferencePicture | null = null;
  #problem: string | null = null;
  #released = false;
  #release: () => void = () => undefined;

  constructor(
    lease: Pick<AssetLease<PixelDocument>, "document" | "ready" | "release">
  ) {
    super();
    this.#lease = lease;
    lease.ready.then(this.#draw).catch((error: unknown) => {
      this.#problem = errorMessage(error);
      this.emit("change");
    });
  }

  get picture(): ReferencePicture | null {
    return this.#picture;
  }

  get problem(): string | null {
    return this.#problem;
  }

  release(): void {
    this.#released = true;
    this.#release();
    this.#lease.release();
    this.removeAllListeners();
  }

  readonly #draw = (): void => {
    if (this.#released) {
      return;
    }

    const pixels = this.#lease.document;
    const { canvas, texture } = pixelModelTexture(pixels);
    const changed = () => this.emit("change");
    this.#picture = {
      map: texture.map,
      get aspect() {
        const { x, y } = pixels.size();

        return x / y;
      }
    };
    this.#release = combineReleases([
      pixels.subscribe("changed", changed),
      canvas.subscribe("resized", changed),
      () => canvas.dispose()
    ]);
    changed();
  };
}
