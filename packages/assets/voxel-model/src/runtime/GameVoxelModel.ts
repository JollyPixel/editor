// Import Third-party Dependencies
import type { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type { ModelTreeReader } from "../model/index.ts";
import { ModelPrototype } from "./ModelPrototype.ts";
import {
  pixelModelTexture,
  type ModelTexture
} from "./pixelModelTexture.ts";
import type {
  VoxelModelSource,
  VoxelModelView,
  VoxelModelViewOptions
} from "./VoxelModelSource.ts";

export class GameVoxelModel implements VoxelModelSource {
  readonly tree: ModelTreeReader;
  readonly texture: ModelTexture;

  readonly #prototype: ModelPrototype;

  constructor(
    tree: ModelTreeReader,
    pixels: PixelDocument
  ) {
    this.tree = tree;
    this.texture = pixelModelTexture(pixels).texture;
    this.#prototype = new ModelPrototype(tree, this.texture);
  }

  createView(
    options: VoxelModelViewOptions
  ): VoxelModelView {
    return this.#prototype.copy(options.baked);
  }
}
