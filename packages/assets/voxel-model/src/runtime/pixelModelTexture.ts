// Import Third-party Dependencies
import type * as THREE from "three";
import { PixelCanvasTexture } from "@jolly-pixel/asset.pixel-art/runtime";
import type {
  PixelDocument,
  Vec2
} from "@jolly-pixel/pixel-draw.renderer";

export interface ModelTexture {
  readonly map: THREE.Texture;
  size(): Vec2;
}

export interface PixelModelTexture {
  readonly canvas: PixelCanvasTexture;
  readonly texture: ModelTexture;
}

export function pixelModelTexture(
  pixels: PixelDocument
): PixelModelTexture {
  const canvas = new PixelCanvasTexture({
    document: pixels,
    get textureSize() {
      return pixels.size();
    },
    textureCanvas: () => pixels.buffer.canvas()
  }, {
    flush: "immediate"
  });

  return {
    canvas,
    texture: {
      map: canvas.texture,
      size: () => pixels.size()
    }
  };
}
