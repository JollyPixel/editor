// Import Third-party Dependencies
import { pixelArtDocumentKind } from "@jolly-pixel/asset.pixel-art/client";
import {
  linkedTextureId,
  voxelModelDocumentKind,
  type ModelDependencies,
  type ModelDocument
} from "@jolly-pixel/asset.voxel-model/client";
import type {
  AssetLease,
  AssetLeases
} from "@jolly-pixel/editor.host";
import type { SceneViewerHold } from "@jolly-pixel/editor.host/scene";
import type { PixelCanvasTexture } from "@jolly-pixel/asset.pixel-art/runtime";
import type { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";
import {
  ModelView,
  pixelModelTexture,
  type ModelViewTexture,
  type VoxelModelSource,
  type VoxelModelViewOptions
} from "@jolly-pixel/asset.voxel-model/runtime";

// CONSTANTS
export const VOXEL_MODEL_DOCUMENT_KIND = voxelModelDocumentKind();
export const MODEL_TEXTURE_DOCUMENT_KIND = pixelArtDocumentKind();

export interface VoxelModelViewerOptions {
  assets: AssetLeases;
  dependencies: ModelDependencies;
  modelId: string;
}

export class VoxelModelViewer implements VoxelModelSource {
  static readonly kinds = [
    VOXEL_MODEL_DOCUMENT_KIND,
    MODEL_TEXTURE_DOCUMENT_KIND
  ] as const;

  readonly document: ModelDocument;
  readonly texture: ModelViewTexture;
  readonly ready: Promise<void>;
  readonly #model: AssetLease<ModelDocument>;
  readonly #pixels: AssetLease<PixelDocument>;
  readonly #canvas: PixelCanvasTexture;
  readonly #views = new Set<ModelView>();

  readonly #onPixelsChanged = (): void => {
    for (const view of this.#views) {
      view.requestFrame();
    }
  };

  readonly #onTextureResized = (): void => {
    for (const view of this.#views) {
      view.remapTexture();
    }
  };

  constructor(
    options: VoxelModelViewerOptions
  ) {
    const { assets, modelId } = options;
    const textureId = linkedTextureId(options.dependencies, modelId);

    this.#model = assets.open(VOXEL_MODEL_DOCUMENT_KIND, modelId);
    this.#pixels = assets.open(MODEL_TEXTURE_DOCUMENT_KIND, textureId);
    this.document = this.#model.document;
    this.ready = Promise.all([this.#model.ready, this.#pixels.ready])
      .then(() => undefined);
    this.ready.catch(() => undefined);

    const pixels = this.#pixels.document;
    const { canvas, texture } = pixelModelTexture(pixels);
    this.#canvas = canvas;
    this.texture = texture;
    this.#canvas.on("resized", this.#onTextureResized);
    pixels.on("changed", this.#onPixelsChanged);
  }

  createView(
    options: VoxelModelViewOptions,
    hold: SceneViewerHold = (detach) => detach
  ): ModelView {
    const view: ModelView = new ModelView({
      document: this.document,
      texture: this.texture,
      requestFrame: options.requestFrame,
      onDispose: hold(() => this.#views.delete(view))
    });
    this.#views.add(view);

    return view;
  }

  release(): void {
    this.#views.clear();
    this.#pixels.document.off("changed", this.#onPixelsChanged);
    this.#canvas.dispose();
    this.#pixels.release();
    this.#model.release();
  }
}
