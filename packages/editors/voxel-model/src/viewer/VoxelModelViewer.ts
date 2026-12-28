// Import Third-party Dependencies
import { pixelArtDocumentKind } from "@jolly-pixel/asset.pixel-art/client";
import {
  linkedTextureId,
  voxelModelDocumentKind,
  type ModelDependencies,
  type ModelDocument
} from "@jolly-pixel/asset.voxel-model/client";
import type {
  AssetOpener,
  AssetLease
} from "@jolly-pixel/asset-server/client";
import type { SceneViewerHold } from "@jolly-pixel/asset.scene/contract";
import type { PixelCanvasTexture } from "@jolly-pixel/asset.pixel-art/runtime";
import type { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";
import {
  ModelPrototype,
  pixelModelTexture,
  type ModelTexture,
  type VoxelModelSource,
  type VoxelModelViewOptions
} from "@jolly-pixel/asset.voxel-model/runtime";

// Import Internal Dependencies
import { SceneModelCopy } from "./SceneModelCopy.ts";

// CONSTANTS
export const VOXEL_MODEL_DOCUMENT_KIND = voxelModelDocumentKind();
export const MODEL_TEXTURE_DOCUMENT_KIND = pixelArtDocumentKind();

export interface VoxelModelViewerOptions {
  assets: AssetOpener;
  dependencies: ModelDependencies;
  modelId: string;
}

export class VoxelModelViewer implements VoxelModelSource {
  static readonly kinds = [
    VOXEL_MODEL_DOCUMENT_KIND,
    MODEL_TEXTURE_DOCUMENT_KIND
  ] as const;

  readonly document: ModelDocument;
  readonly texture: ModelTexture;
  readonly ready: Promise<void>;
  readonly #model: AssetLease<ModelDocument>;
  readonly #pixels: AssetLease<PixelDocument>;
  readonly #canvas: PixelCanvasTexture;
  readonly #views = new Set<SceneModelCopy>();
  readonly #prototype: ModelPrototype;
  readonly #unsubscribe: Array<() => void>;

  readonly #onPixelsChanged = (): void => {
    for (const view of this.#views) {
      view.requestFrame();
    }
  };

  readonly #rebuild = (): void => {
    this.#prototype.dispose();
    for (const view of this.#views) {
      view.refresh(this.#prototype);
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
    this.#prototype = new ModelPrototype(this.document.tree, texture);
    this.#unsubscribe = [
      this.document.subscribe("change", this.#rebuild),
      this.document.subscribe("reset", this.#rebuild),
      this.#canvas.subscribe("resized", this.#rebuild)
    ];
    pixels.on("changed", this.#onPixelsChanged);
  }

  createView(
    options: VoxelModelViewOptions,
    hold: SceneViewerHold = (detach) => detach
  ): SceneModelCopy {
    const view: SceneModelCopy = new SceneModelCopy(
      this.#prototype,
      options,
      hold(() => this.#views.delete(view))
    );
    this.#views.add(view);

    return view;
  }

  release(): void {
    for (const unsubscribe of this.#unsubscribe) {
      unsubscribe();
    }
    this.#views.clear();
    this.#prototype.dispose();
    this.#pixels.document.off("changed", this.#onPixelsChanged);
    this.#canvas.dispose();
    this.#pixels.release();
    this.#model.release();
  }
}
