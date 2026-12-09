// Import Third-party Dependencies
import type { ResolvedBlockDefinition } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { EditorMapSignals } from "../../../map/EditorMap.ts";
import type { PreviewStage } from "../../preview/PreviewStage.ts";
import type { BlockRenderSources } from "../rendering/BlockRenderSources.ts";
import { BlockPreviewMeshes } from "../rendering/BlockPreviewMeshes.ts";
import {
  BlockThumbnails,
  type ThumbnailStore
} from "./thumbnails/BlockThumbnails.ts";

export interface LibraryMap extends EditorMapSignals {
  readonly ready: boolean;
  readonly blocks: Iterable<ResolvedBlockDefinition>;
}

export interface BlockLibraryPreviewsOptions {
  sources: BlockRenderSources;
  editorMap: LibraryMap;
  stage: Pick<PreviewStage, "prepare">;
  store: ThumbnailStore;
}

export class BlockLibraryPreviews {
  readonly meshes: BlockPreviewMeshes;
  readonly thumbnails: BlockThumbnails;

  readonly #editorMap: LibraryMap;
  readonly #stage: Pick<PreviewStage, "prepare">;
  readonly #stopWatchingBlocks: () => void;

  constructor(
    options: BlockLibraryPreviewsOptions
  ) {
    this.meshes = new BlockPreviewMeshes(options.sources);
    this.thumbnails = new BlockThumbnails({
      sources: options.sources,
      store: options.store
    });
    this.#editorMap = options.editorMap;
    this.#stage = options.stage;
    this.#stopWatchingBlocks = this.#editorMap.subscribe(
      "blockRegistryChanged",
      () => this.#warm()
    );
    if (this.#editorMap.ready) {
      this.#warm();
    }
  }

  dispose(): void {
    this.#stopWatchingBlocks();
    this.meshes.dispose();
    this.thumbnails.dispose();
  }

  #warm(): void {
    this.meshes.sync(this.#editorMap.blocks);
    this.#stage.prepare(this.meshes.meshes());
    this.thumbnails.preload(this.meshes.entries());
  }
}
