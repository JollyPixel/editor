// Import Third-party Dependencies
import type { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type { ModelDocument } from "../model/index.ts";
import type { ModelViewTexture } from "./ModelView.ts";
import { ModelPrototype } from "./ModelPrototype.ts";
import { pixelModelTexture } from "./pixelModelTexture.ts";
import type {
  VoxelModelSource,
  VoxelModelView,
  VoxelModelViewOptions
} from "./VoxelModelSource.ts";

export class GameVoxelModel implements VoxelModelSource {
  readonly document: ModelDocument;
  readonly texture: ModelViewTexture;

  readonly #prototype: ModelPrototype;

  constructor(
    document: ModelDocument,
    pixels: PixelDocument
  ) {
    this.document = document;
    this.texture = pixelModelTexture(pixels).texture;
    this.#prototype = new ModelPrototype(document, this.texture);
  }

  createView(
    options: VoxelModelViewOptions
  ): VoxelModelView {
    return this.#prototype.copy(options.baked);
  }
}
