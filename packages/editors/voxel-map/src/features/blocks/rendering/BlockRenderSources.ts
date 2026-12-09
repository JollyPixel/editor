// Import Third-party Dependencies
import {
  BlockPieces,
  type BlockShapeRegistry,
  type MaterialGroupList,
  type BlocksetAtlases,
  type VoxelView
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  AtlasPixels,
  type ImagePixelReader
} from "./AtlasPixels.ts";
import { TileOpacityProbe } from "./tileOpacity.ts";
import { BlockRenderChanges } from "./BlockRenderChanges.ts";

export interface BlockRenderSourcesOptions {
  shapes: BlockShapeRegistry;
  atlases: BlocksetAtlases;
  materialGroups?: MaterialGroupList;
  readPixels?: ImagePixelReader;
}

export class BlockRenderSources {
  static fromView(
    view: VoxelView
  ): BlockRenderSources {
    return new BlockRenderSources({
      shapes: view.shapes,
      atlases: view.atlases,
      materialGroups: view.document.materialGroups
    });
  }

  readonly shapes: BlockShapeRegistry;
  readonly atlases: BlocksetAtlases;
  readonly materialGroups: MaterialGroupList | undefined;
  readonly atlasPixels: AtlasPixels;
  readonly tileOpacity: TileOpacityProbe;

  constructor(
    options: BlockRenderSourcesOptions
  ) {
    this.shapes = options.shapes;
    this.atlases = options.atlases;
    this.materialGroups = options.materialGroups;
    this.atlasPixels = new AtlasPixels(options.atlases, options.readPixels);
    this.tileOpacity = new TileOpacityProbe(options.atlases, this.atlasPixels);
  }

  createPieces(): BlockPieces {
    return new BlockPieces({
      shapes: this.shapes,
      atlases: this.atlases,
      emptyTile: (ref, alphaCutoff) => this.tileOpacity.isEmpty(ref, alphaCutoff)
    });
  }

  watchChanges(): BlockRenderChanges {
    return new BlockRenderChanges(this);
  }
}
