// Import Third-party Dependencies
import type {
  ResolvedTileRef,
  BlocksetAtlases
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type {
  AtlasPixels,
  AtlasSnapshot,
  PixelBuffer
} from "./AtlasPixels.ts";

export interface TexelSquare {
  x: number;
  y: number;
  size: number;
}

function hasVisiblePixel(
  buffer: PixelBuffer,
  rect: TexelSquare,
  alphaCutoff: number
): boolean {
  const threshold = Math.max(1, Math.ceil(alphaCutoff * 255));
  const left = Math.max(0, rect.x);
  const top = Math.max(0, rect.y);
  const right = Math.min(buffer.width, rect.x + rect.size);
  const bottom = Math.min(buffer.height, rect.y + rect.size);

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      if (buffer.data[(((y * buffer.width) + x) * 4) + 3] >= threshold) {
        return true;
      }
    }
  }

  return false;
}

export class TileOpacityProbe {
  readonly #atlases: BlocksetAtlases;
  readonly #pixels: AtlasPixels;
  readonly #empties = new WeakMap<AtlasSnapshot, Map<string, boolean>>();

  constructor(
    atlases: BlocksetAtlases,
    pixels: AtlasPixels
  ) {
    this.#atlases = atlases;
    this.#pixels = pixels;
  }

  isEmpty(
    ref: ResolvedTileRef | undefined,
    alphaCutoff: number
  ): boolean {
    if (ref === undefined) {
      return true;
    }

    const atlas = this.#atlases.get(ref.blocksetId);
    if (atlas === undefined) {
      return true;
    }

    const snapshot = this.#pixels.read(ref.blocksetId);
    if (snapshot === null) {
      return false;
    }

    const { tileSize } = atlas.def;
    const size = ref.size ?? tileSize;
    const key = `${ref.col}:${ref.row}:${size}:${alphaCutoff}`;
    const empties = this.#resolveEmpties(snapshot);
    const cached = empties.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const empty = !hasVisiblePixel(
      snapshot.pixels,
      {
        x: ref.col * tileSize,
        y: ref.row * tileSize,
        size
      },
      alphaCutoff
    );
    empties.set(key, empty);

    return empty;
  }

  #resolveEmpties(
    snapshot: AtlasSnapshot
  ): Map<string, boolean> {
    let empties = this.#empties.get(snapshot);
    if (empties === undefined) {
      empties = new Map();
      this.#empties.set(snapshot, empties);
    }

    return empties;
  }
}
