// Import Third-party Dependencies
import type { TerrainDocument } from "@jolly-pixel/asset.terrain/client";
import { encodeGrayPng } from "@jolly-pixel/image";
import {
  CHUNK_COORDINATE_RANGE,
  ChunkGrid,
  ChunkRect,
  decodeHeightmapPng,
  decodeRaw,
  encodeRaw,
  HeightRange,
  HeightRaster,
  InvalidImageError,
  MAX_EXCHANGE_IMAGE_SIDE,
  MAX_TERRAIN_CHUNKS,
  parseHeightmapSidecar,
  SPLAT_TEXELS,
  SplatRaster,
  type ChunkContents,
  type ChunkTier,
  type GrayImage,
  type HeightmapSidecar,
  type ImportRefusal,
  type SplatMask
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import {
  TERRAIN_HISTORY_SCOPE,
  type TerrainHistory
} from "../../../shared/terrainHistory.ts";

// CONSTANTS
const kRefusals: Readonly<Record<ImportRefusal, string>> = {
  "out-of-range": "The rectangle leaves the terrain's coordinates, " +
    `${CHUNK_COORDINATE_RANGE.min} to ${CHUNK_COORDINATE_RANGE.max}.`,
  "too-many-chunks": `The chunks this adds would pass the limit of ${MAX_TERRAIN_CHUNKS}.`,
  disconnected: "The rectangle must touch the terrain to add chunks."
};
const kEmptyRect = "The rectangle holds no chunk.";
const kStaleImport = "The terrain changed while importing; nothing was written. Try again.";

export type HeightmapFormat = "png" | "raw";

export interface ExchangeFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export type HeightBounds = Pick<HeightRange, "min" | "max">;

export interface ChosenHeightmap {
  readonly image: GrayImage;
  readonly sidecar: HeightmapSidecar | null;
}

export interface ChosenMask {
  readonly name: string;
  readonly image: GrayImage;
  readonly slot: number | null;
}

export interface TerrainExchangeOptions {
  document: Pick<
    TerrainDocument,
    "terrain" | "materials" | "stream" | "importRefusal" | "importHeights" | "importSplat"
  >;
  history: Pick<TerrainHistory, "record">;
  baseName: string;
}

export class TerrainExchange {
  #options: TerrainExchangeOptions;

  constructor(
    options: TerrainExchangeOptions
  ) {
    this.#options = options;
  }

  wholeRect(): ChunkRect {
    return ChunkRect.around(this.#options.document.terrain.overview.coords());
  }

  async exportHeightmap(
    rect: ChunkRect,
    tier: ChunkTier,
    format: HeightmapFormat
  ): Promise<ExchangeFile[]> {
    assertImageSide(rect, ChunkGrid.at(tier).resolution);
    const raster = await HeightRaster.read(this.#read(rect), rect, tier);
    if (raster === null) {
      throw new InvalidImageError(kEmptyRect);
    }

    const { width, height, range } = raster;
    const image = raster.toImage(range);
    const sidecar: HeightmapSidecar = { ...range, width, height, tier, rect };
    const { baseName } = this.#options;

    return [
      {
        name: `${baseName}.${format === "png" ? "png" : "r16"}`,
        bytes: format === "png" ? await encodeGrayPng(image) : encodeRaw(image)
      },
      {
        name: `${baseName}.json`,
        bytes: new TextEncoder().encode(JSON.stringify(sidecar, null, 2))
      }
    ];
  }

  async exportSplat(
    rect: ChunkRect
  ): Promise<ExchangeFile[]> {
    assertImageSide(rect, SPLAT_TEXELS);
    const { document, baseName } = this.#options;
    const { masks } = await SplatRaster.read(this.#read(rect), rect);
    if (masks.length === 0) {
      throw new InvalidImageError(kEmptyRect);
    }

    return Promise.all(masks.map(async({ slot, image }) => {
      const material = document.materials.materialAt(slot)?.name ?? `slot-${slot}`;

      return { name: `${baseName}_${fileWord(material)}.png`, bytes: await encodeGrayPng(image) };
    }));
  }

  async chooseHeightmap(
    files: readonly ExchangeFile[]
  ): Promise<ChosenHeightmap> {
    const sidecarFile = files.find(({ name }) => name.toLowerCase().endsWith(".json"));
    const imageFile = files.find((file) => file !== sidecarFile);
    if (imageFile === undefined) {
      throw new InvalidImageError("Choose a PNG or RAW heightmap with the sidecar.");
    }

    const sidecar = sidecarFile === undefined ?
      null :
      parseHeightmapSidecar(new TextDecoder().decode(sidecarFile.bytes));
    if (sidecarFile !== undefined && sidecar === null) {
      throw new InvalidImageError(`${sidecarFile.name} is not a heightmap sidecar.`);
    }

    return {
      image: imageFile.name.toLowerCase().endsWith(".png") ?
        await decodeHeightmapPng(imageFile.bytes) :
        decodeRaw(imageFile.bytes, sidecar ?? undefined),
      sidecar
    };
  }

  chooseMasks(
    files: readonly ExchangeFile[]
  ): Promise<ChosenMask[]> {
    return Promise.all(files.map(async({ name, bytes }) => {
      return { name, image: await decodeHeightmapPng(bytes), slot: this.#matchMaterial(name) };
    }));
  }

  async importHeightmap(
    image: GrayImage,
    rect: ChunkRect,
    tier: ChunkTier,
    { min, max }: HeightBounds
  ): Promise<void> {
    const { document, history } = this.#options;
    assertImageSide(rect, ChunkGrid.at(tier).resolution);
    if (min > max) {
      throw new InvalidImageError("The lowest height must not be above the highest.");
    }

    const refusal = document.importRefusal(rect);
    if (refusal !== null) {
      throw new InvalidImageError(kRefusals[refusal]);
    }

    const raster = HeightRaster.fromImage(image, new HeightRange(min, max), rect, tier);
    const before = await this.#readAll(rect);
    const imported = history.record(
      TERRAIN_HISTORY_SCOPE,
      "Import heightmap",
      () => document.importHeights(raster, before)
    );
    if (!imported) {
      throw new InvalidImageError(kStaleImport);
    }
  }

  async importSplat(
    rect: ChunkRect,
    masks: readonly SplatMask[]
  ): Promise<void> {
    const { document, history } = this.#options;
    assertImageSide(rect, SPLAT_TEXELS);
    const before = await this.#readAll(rect);
    if (before.length === 0) {
      throw new InvalidImageError(kEmptyRect);
    }

    const raster = SplatRaster.fromMasks(masks, rect);
    const imported = history.record(
      TERRAIN_HISTORY_SCOPE,
      "Import splat map",
      () => document.importSplat(raster, before)
    );
    if (!imported) {
      throw new InvalidImageError(kStaleImport);
    }
  }

  #read(
    rect: ChunkRect
  ): AsyncIterable<ChunkContents> {
    return this.#options.document.stream.read(rect.coords());
  }

  async #readAll(
    rect: ChunkRect
  ): Promise<ChunkContents[]> {
    const contents: ChunkContents[] = [];
    for await (const chunk of this.#read(rect)) {
      contents.push(chunk);
    }

    return contents;
  }

  #matchMaterial(
    fileName: string
  ): number | null {
    const stem = fileWord(fileName.replace(/\.[^.]*$/, ""));
    const matches = this.#options.document.materials.materials()
      .filter(({ name }) => stem === fileWord(name) || stem.endsWith(`_${fileWord(name)}`))
      .sort((left, right) => right.name.length - left.name.length);

    return matches[0]?.slot ?? null;
  }
}

function assertImageSide(
  { columns, rows }: ChunkRect,
  resolution: number
): void {
  if (Math.max(columns, rows) * resolution > MAX_EXCHANGE_IMAGE_SIDE) {
    throw new InvalidImageError(
      `An image side stops at ${MAX_EXCHANGE_IMAGE_SIDE} px: pick a smaller rectangle or a lower detail.`
    );
  }
}

function fileWord(
  name: string
): string {
  return name.trim().toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, "-");
}
