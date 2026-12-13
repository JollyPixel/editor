// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  type Canvas2D,
  createCanvas2D
} from "./Canvas2D.ts";

export interface CanvasSpriteOptions {
  /**
   * Canvas width in pixels, and the widest `fitContent` can make it.
   */
  width: number;
  /**
   * Canvas height in pixels.
   */
  height: number;
  /**
   * Sprite width in world units at the full canvas `width`; every canvas
   * pixel keeps that world size when `fitContent` narrows the canvas.
   */
  worldWidth: number;
  renderOrder: number;
}

export abstract class CanvasSprite extends THREE.Sprite {
  #canvas: Canvas2D;
  #texture: THREE.CanvasTexture;
  #maxWidth: number;
  #worldUnitsPerPixel: number;
  #disposed = false;

  constructor(
    options: CanvasSpriteOptions
  ) {
    const { width, height, worldWidth, renderOrder } = options;

    const canvas = createCanvas2D(width, height);
    const texture = new THREE.CanvasTexture(canvas.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    super(
      new THREE.SpriteMaterial({
        map: texture,
        depthTest: false,
        depthWrite: false,
        transparent: true
      })
    );

    this.#canvas = canvas;
    this.#texture = texture;
    this.#maxWidth = width;
    this.#worldUnitsPerPixel = worldWidth / width;
    this.scale.set(
      worldWidth,
      height * this.#worldUnitsPerPixel,
      1
    );
    this.renderOrder = renderOrder;
  }

  override dispose(): void {
    if (this.#disposed) {
      return;
    }

    this.#disposed = true;
    this.#texture.dispose();
    this.material.dispose();
  }

  protected redraw(): void {
    const { context, canvas } = this.#canvas;
    const width = Math.min(
      this.#maxWidth,
      Math.ceil(this.fitContent(context, this.#maxWidth))
    );

    if (width === canvas.width) {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
    else {
      canvas.width = width;
      this.#texture.dispose();
      this.scale.x = width * this.#worldUnitsPerPixel;
    }

    this.paint(context, canvas.width, canvas.height);
    this.#texture.needsUpdate = true;
  }

  protected fitContent(
    _context: CanvasRenderingContext2D,
    maxWidth: number
  ): number {
    return maxWidth;
  }

  protected abstract paint(
    context: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void;
}
