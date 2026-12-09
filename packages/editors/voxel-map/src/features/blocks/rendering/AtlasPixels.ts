// Import Third-party Dependencies
import type {
  AtlasImage,
  AtlasTexture,
  BlocksetAtlases
} from "@jolly-pixel/voxel.renderer";

export interface PixelBuffer {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

export interface AtlasSnapshot {
  readonly pixels: PixelBuffer;
}

export type ImagePixelReader = (
  image: AtlasTexture["image"]
) => PixelBuffer | null;

interface TextureRead {
  version: number;
  image: AtlasTexture["image"];
  snapshot: AtlasSnapshot | null;
}

export class AtlasPixels {
  readonly #atlases: BlocksetAtlases;
  readonly #reader: ImagePixelReader;
  readonly #reads = new WeakMap<AtlasTexture, TextureRead>();

  constructor(
    atlases: BlocksetAtlases,
    reader: ImagePixelReader = readImagePixels
  ) {
    this.#atlases = atlases;
    this.#reader = reader;
  }

  read(
    blocksetId: string | undefined
  ): AtlasSnapshot | null {
    const atlas = this.#atlases.get(blocksetId);
    if (atlas === undefined) {
      return null;
    }

    const { texture } = atlas;
    const cached = this.#reads.get(texture);
    if (
      cached !== undefined &&
      cached.version === texture.version &&
      cached.image === texture.image
    ) {
      return cached.snapshot;
    }

    const pixels = this.#reader(texture.image);
    const snapshot = pixels === null ? null : { pixels };
    this.#reads.set(texture, {
      version: texture.version,
      image: texture.image,
      snapshot
    });

    return snapshot;
  }
}

export function readImagePixels(
  image: AtlasTexture["image"]
): PixelBuffer | null {
  if (!isAtlasImage(image)) {
    return null;
  }

  const isImage = "naturalWidth" in image;
  if (isImage && !image.complete) {
    return null;
  }

  const width = (isImage && image.naturalWidth) || image.width;
  const height = (isImage && image.naturalHeight) || image.height;
  if (width === 0 || height === 0) {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext(
    "2d",
    { willReadFrequently: true }
  );
  if (!context) {
    return null;
  }

  try {
    context.drawImage(image, 0, 0);

    return context.getImageData(0, 0, width, height);
  }
  catch {
    return null;
  }
}

function isAtlasImage(
  image: AtlasTexture["image"]
): image is AtlasImage {
  return image instanceof HTMLImageElement ||
    image instanceof HTMLCanvasElement;
}
