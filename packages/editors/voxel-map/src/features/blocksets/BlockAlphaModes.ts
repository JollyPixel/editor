// Import Third-party Dependencies
import {
  BlockTextureLayout,
  BlockTextures,
  resolveBlockDefinition,
  type BlockAlphaMode,
  type BlockDefinition,
  type ResolvedBlockDefinition,
  type VoxelView
} from "@jolly-pixel/voxel.renderer";
import {
  RectArea,
  type PixelDocument,
  type PixelTransparency,
  type SelectionRect
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { findBlocksReferencingBlockset } from "./blockTextureTiles.ts";

export interface BlocksetPixels {
  readonly tileSize: number;
  readonly pixels: Pick<PixelDocument, "transparency">;
}

export interface BlockAlphaModesOptions {
  view: VoxelView;
  resolvePixels: (
    blocksetId: string
  ) => BlocksetPixels | undefined;
}

function resolveAlphaMode(
  current: BlockAlphaMode | undefined,
  transparency: PixelTransparency
): BlockAlphaMode {
  switch (transparency) {
    case "opaque":
      return "opaque";
    case "cutout":
      return current === "blend" ? "blend" : "mask";
    case "translucent":
      return current === "mask" ? "mask" : "blend";
    default:
      return transparency satisfies never;
  }
}

function toOpaque(
  block: ResolvedBlockDefinition
): ResolvedBlockDefinition {
  const opaque: ResolvedBlockDefinition = {
    ...block,
    alphaMode: "opaque"
  };
  delete opaque.side;
  delete opaque.cullCoveredFaces;

  return opaque;
}

export class BlockAlphaModes {
  readonly #view: VoxelView;
  readonly #resolvePixels: (
    blocksetId: string
  ) => BlocksetPixels | undefined;

  constructor(
    options: BlockAlphaModesOptions
  ) {
    this.#view = options.view;
    this.#resolvePixels = options.resolvePixels;
  }

  resolve(
    block: BlockDefinition,
    defaultBlocksetId: string | null = null
  ): ResolvedBlockDefinition {
    const resolved = resolveBlockDefinition(block);
    const transparency = this.#transparency(
      BlockTextures.fromBlock(resolved)
        .withDefaultBlockset(defaultBlocksetId)
        .createTexturedBlock(resolved)
    );
    if (transparency === null) {
      return resolved;
    }

    const alphaMode = resolveAlphaMode(
      resolved.alphaMode,
      transparency
    );

    if (alphaMode === (resolved.alphaMode ?? "opaque")) {
      return resolved;
    }

    return alphaMode === "opaque" ?
      toOpaque(resolved) :
      {
        ...resolved,
        alphaMode
      };
  }

  staleIn(
    blocksetId: string,
    bounds?: SelectionRect
  ): ResolvedBlockDefinition[] {
    const source = this.#resolvePixels(blocksetId);
    if (source === undefined) {
      return [];
    }

    const { shapes, document } = this.#view;
    const affected = findBlocksReferencingBlockset(
      document.blocks,
      (shapeId) => shapes.get(shapeId),
      blocksetId,
      source.tileSize
    );

    const area = bounds === undefined ? null : RectArea.from(bounds);

    return affected.flatMap(({ block, rects }) => {
      if (area && !rects.some((rect) => area.intersects(rect))) {
        return [];
      }
      const resolved = this.resolve(block);

      return resolved.alphaMode === block.alphaMode ? [] : [resolved];
    });
  }

  #transparency(
    block: ResolvedBlockDefinition
  ): PixelTransparency | null {
    const shape = this.#view.shapes.get(block.shapeId);
    const blocksetIds = new Set(
      BlockTextureLayout.fromShape(block, shape).slots.flatMap(
        ({ tile }) => (tile.blocksetId === undefined ? [] : [tile.blocksetId])
      )
    );
    if (blocksetIds.size === 0) {
      return null;
    }

    let known = true;
    let transparency: PixelTransparency = "opaque";
    for (const blocksetId of blocksetIds) {
      const source = this.#resolvePixels(blocksetId);
      if (source === undefined) {
        known = false;
        continue;
      }

      const [entry] = findBlocksReferencingBlockset(
        [block],
        () => shape,
        blocksetId,
        source.tileSize
      );
      for (const geometry of entry?.geometries ?? []) {
        const tile = source.pixels.transparency(geometry);
        if (tile === "translucent") {
          return tile;
        }
        if (tile === "cutout") {
          transparency = tile;
        }
      }
    }

    return known ? transparency : null;
  }
}
