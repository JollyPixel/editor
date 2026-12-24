// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kEmulatedBrowserWindow = new Window();
const kContexts = new WeakMap<HTMLCanvasElement, CanvasContextMock>();

type Raster = Pick<ImageData, "width" | "height" | "data">;

class CanvasContextMock {
  imageSmoothingEnabled = true;
  #canvas: HTMLCanvasElement;
  #raster: Raster = this.createImageData(0, 0);

  constructor(
    canvas: HTMLCanvasElement
  ) {
    this.#canvas = canvas;
  }

  createImageData(
    width: number,
    height: number
  ): Raster {
    return {
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4)
    };
  }

  putImageData(
    raster: Raster,
    ...origin: number[]
  ): void {
    this.#assertWhole([...origin, raster.width, raster.height]);
    this.#raster = raster;
  }

  drawImage(
    raster: Raster,
    ...origin: number[]
  ): void {
    this.putImageData(raster, ...origin);
  }

  getImageData(
    ...area: number[]
  ): Raster {
    this.#assertWhole(area);

    return this.#raster;
  }

  #assertWhole(
    area: number[]
  ): void {
    assert.deepEqual(area, [0, 0, this.#canvas.width, this.#canvas.height]);
  }
}

Object.assign(kEmulatedBrowserWindow.HTMLCanvasElement.prototype, {
  getContext(this: HTMLCanvasElement) {
    const context = kContexts.get(this) ?? new CanvasContextMock(this);
    kContexts.set(this, context);

    return context;
  }
});
Object.assign(globalThis, {
  window: kEmulatedBrowserWindow,
  document: kEmulatedBrowserWindow.document,
  HTMLCanvasElement: kEmulatedBrowserWindow.HTMLCanvasElement
});
