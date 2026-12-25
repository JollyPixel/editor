// Import Node.js Dependencies
import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";

// Import Third-party Dependencies
import {
  decodePng,
  encodePng
} from "@jolly-pixel/image";
import type { Page } from "@playwright/test";

// Import Internal Dependencies
import type {
  PixelRect,
  TexturePoint
} from "./canvas.ts";

export interface PngFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export function uniqueName(
  slug: string
): string {
  return `e2e-${slug}-${Date.now()}`;
}

export async function pngFile(
  name: string,
  size: TexturePoint,
  rects: PixelRect[] = []
): Promise<PngFile> {
  const data = new Uint8ClampedArray(size.x * size.y * 4);
  for (const rect of rects) {
    const rgba = Buffer.from(rect.color.slice(1).padEnd(8, "f"), "hex");
    for (let y = rect.y; y < rect.y + (rect.height ?? 1); y++) {
      for (let x = rect.x; x < rect.x + (rect.width ?? 1); x++) {
        data.set(rgba, ((y * size.x) + x) * 4);
      }
    }
  }
  const png = await encodePng({
    width: size.x,
    height: size.y,
    data
  });

  return {
    name,
    mimeType: "image/png",
    buffer: Buffer.from(png)
  };
}

export async function downloadPng(
  page: Page,
  trigger: () => Promise<void>
) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    trigger()
  ]);
  const { width, height, data } = await decodePng(await readFile(await download.path()));

  return {
    name: download.suggestedFilename(),
    size: { x: width, y: height },
    pixelAt: ({ x, y }: TexturePoint) => {
      const offset = ((y * width) + x) * 4;

      return Array.from(data.subarray(offset, offset + 4));
    }
  };
}
