// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  PixelBuffer,
  type PixelBufferOptions
} from "./PixelBuffer.ts";
import { RectArea } from "../utils/RectArea.ts";
import type {
  RGBA8,
  SelectionRect,
  Vec2
} from "../types.ts";
import type {
  DefaultPixelBuffer
} from "./types.ts";
import type { ColorGroup } from "./colorGroups.ts";

// CONSTANTS
const kReadback: CanvasRenderingContext2DSettings = {
  willReadFrequently: true
};

export type CanvasBufferOptions = PixelBufferOptions;

export interface CanvasBufferPixelsOptions {
  copy?: boolean;
}

export type CanvasBufferEvent = {
  changed: (
    event: { bounds: SelectionRect; }
  ) => void;
  resized: (
    event: { size: Vec2; }
  ) => void;
  replaced: (
    event: { size: Vec2; }
  ) => void;
};

interface CanvasSurface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

export class CanvasBuffer extends Emitter<
  CanvasBufferEvent
> implements DefaultPixelBuffer {
  #buffer: PixelBuffer;
  #surface: CanvasSurface | null = null;
  #onContextRestored = () => {
    const { x: width, y: height } = this.#buffer.size();
    this.#refresh({ x: 0, y: 0, width, height });
  };

  constructor(
    options: CanvasBufferOptions
  ) {
    super();

    this.#buffer = new PixelBuffer(options);
  }

  #syncCanvasFromBuffer(
    surface: CanvasSurface
  ): void {
    const size = this.#buffer.size();
    surface.canvas.width = size.x;
    surface.canvas.height = size.y;
    const imageData = surface.ctx.createImageData(
      size.x,
      size.y
    );

    imageData.data.set(
      this.#buffer.pixels()
    );
    surface.ctx.putImageData(imageData, 0, 0);
  }

  canvas(): HTMLCanvasElement {
    if (this.#surface === null) {
      const canvas = document.createElement("canvas");
      this.#surface = {
        canvas,
        ctx: canvasContext(canvas)
      };
      this.#syncCanvasFromBuffer(this.#surface);
      canvas.addEventListener(
        "contextrestored",
        this.#onContextRestored
      );
    }

    return this.#surface.canvas;
  }

  size(): Vec2 {
    return this.#buffer.size();
  }

  get maxSize(): number {
    return this.#buffer.maxSize;
  }

  resize(
    size: Vec2
  ): void {
    this.#buffer.resize(size);
    if (this.#surface !== null) {
      this.#syncCanvasFromBuffer(this.#surface);
    }
    this.emit(
      "resized",
      { size: this.#buffer.size() }
    );
  }

  loadTexture(
    source: HTMLCanvasElement | HTMLImageElement
  ): void {
    const sourceSize: Vec2 = "getContext" in source ?
      { x: source.width, y: source.height } :
      {
        x: source.naturalWidth || source.width,
        y: source.naturalHeight || source.height
      };
    this.#buffer.assertSize(sourceSize);

    let canvas: HTMLCanvasElement;
    if ("getContext" in source) {
      canvas = source;
    }
    else {
      canvas = document.createElement("canvas");
      canvas.width = sourceSize.x;
      canvas.height = sourceSize.y;
      canvasContext(canvas, kReadback).drawImage(source, 0, 0);
    }

    const { data } = canvasContext(canvas, kReadback).getImageData(
      0,
      0,
      sourceSize.x,
      sourceSize.y
    );
    this.replacePixels(data, sourceSize);
  }

  replacePixels(
    pixels: Uint8ClampedArray,
    size: Vec2
  ): void {
    this.#buffer.replacePixels(
      pixels,
      size
    );
    if (this.#surface !== null) {
      this.#syncCanvasFromBuffer(this.#surface);
    }
    this.emit(
      "replaced",
      { size: this.#buffer.size() }
    );
  }

  pixels(
    options: CanvasBufferPixelsOptions = {}
  ): Uint8ClampedArray {
    const pixels = this.#buffer.pixels();

    return options.copy === false ? pixels : pixels.slice();
  }

  drawPixels(
    pixels: Iterable<Vec2>,
    color: RGBA8
  ): void {
    const positions = Array.isArray(pixels) ? pixels : [...pixels];
    this.#buffer.drawPixels(
      positions,
      color
    );
    this.#refreshPositions(positions);
  }

  drawColorGroups(
    groups: Iterable<ColorGroup>
  ): void {
    const positions: Vec2[] = [];

    for (const group of groups) {
      this.#buffer.drawPixels(
        group.positions,
        group.color
      );
      for (const position of group.positions) {
        positions.push(position);
      }
    }
    this.#refreshPositions(positions);
  }

  drawMaskedRegion(
    rect: SelectionRect,
    pixels: RGBA8[],
    mask: boolean[]
  ): void {
    this.#buffer.drawMaskedRegion(
      rect,
      pixels,
      mask
    );
    this.#refresh(rect);
  }

  #refreshPositions(
    positions: Vec2[]
  ): void {
    const dirtyArea = RectArea.bounding(
      positions,
      this.#buffer.size()
    );
    if (dirtyArea !== null) {
      this.#refresh(dirtyArea.bounds);
    }
  }

  #refresh(
    bounds: SelectionRect
  ): void {
    this.#resyncCanvasRegion(bounds);
    this.emit(
      "changed",
      { bounds }
    );
  }

  #resyncCanvasRegion(
    rect: SelectionRect
  ): void {
    const size = this.#buffer.size();
    const area = RectArea.from(rect);
    const clipped = area.intersection(size);
    const surface = this.#surface;
    if (clipped === null || surface === null) {
      return;
    }

    const imageData = surface.ctx.createImageData(
      clipped.width,
      clipped.height
    );
    const pixels = this.#buffer.pixels();
    let destinationIndex = 0;

    for (const row of area.rowsWithin(size)) {
      const sourceIndex = row.indexInBounds * 4;
      const byteLength = row.length * 4;
      imageData.data.set(
        pixels.subarray(
          sourceIndex,
          sourceIndex + byteLength
        ),
        destinationIndex
      );
      destinationIndex += byteLength;
    }

    surface.ctx.putImageData(
      imageData,
      clipped.x,
      clipped.y
    );
  }

  copyToMaster(): void {
    this.#buffer.copyToMaster();
  }

  samplePixel(
    x: number,
    y: number
  ): [number, number, number, number] {
    return this.#buffer.samplePixel(x, y);
  }

  samplePixels(
    positions: Vec2[]
  ): RGBA8[] {
    return this.#buffer.samplePixels(positions);
  }

  findPositions(
    color: RGBA8,
    mask?: Uint8Array
  ): Vec2[] {
    return this.#buffer.findPositions(color, mask);
  }

  hasTransparency(
    rect: SelectionRect
  ): boolean {
    return this.#buffer.hasTransparency(rect);
  }
}

function canvasContext(
  canvas: HTMLCanvasElement,
  settings?: CanvasRenderingContext2DSettings
): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", settings);
  if (ctx === null) {
    throw new Error("CanvasBuffer: the canvas has no 2D context.");
  }

  return ctx;
}
