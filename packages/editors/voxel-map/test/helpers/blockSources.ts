// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockShapeRegistry,
  BlocksetList,
  BlocksetAtlases,
  MaterialGroupList,
  resolveBlockDefinition,
  type BlockDefinition,
  type AtlasImage
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockRenderSources } from "../../src/features/blocks/rendering/BlockRenderSources.ts";
import type { PixelBuffer } from "../../src/features/blocks/rendering/AtlasPixels.ts";

export function atlasTile(
  col: number,
  row = 0
) {
  return {
    blocksetId: "atlas",
    col,
    row
  };
}

export function alphaPixels(
  alphaAt: (x: number) => number
): PixelBuffer {
  const data = new Uint8ClampedArray(4 * 2 * 4);
  for (let index = 0; index < data.length; index += 4) {
    data[index + 3] = alphaAt((index / 4) % 4);
  }

  return {
    width: 4,
    height: 2,
    data
  };
}

export class AtlasFixture {
  readonly atlases = new BlocksetAtlases({
    blocksets: new BlocksetList([
      {
        id: "atlas",
        src: "atlas.png",
        tileSize: 2
      }
    ])
  });
  readonly materialGroups = new MaterialGroupList();
  readonly texture: THREE.Texture<AtlasImage>;
  readonly sources: BlockRenderSources;
  #pixels: PixelBuffer | null = alphaPixels((x) => (x < 2 ? 255 : 0));

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 2;
    this.texture = new THREE.Texture<AtlasImage>(canvas);
    this.atlases.registerTexture("atlas", this.texture);
    this.sources = new BlockRenderSources({
      shapes: BlockShapeRegistry.createDefault(),
      atlases: this.atlases,
      materialGroups: this.materialGroups,
      readPixels: this.readPixels
    });
  }

  readonly readPixels = (): PixelBuffer | null => this.#pixels;

  repaint(
    alphaAt: ((x: number) => number) | null
  ): void {
    this.#pixels = alphaAt === null ? null : alphaPixels(alphaAt);
    this.texture.needsUpdate = true;
  }
}

export function createBlock(
  patch: Partial<BlockDefinition>
) {
  return resolveBlockDefinition({
    id: 1,
    name: "Block",
    shapeId: "cube",
    ...patch
  });
}
