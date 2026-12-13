// Import Internal Dependencies
import { decodePng } from "../png/decodePng.ts";
import {
  createCanvas2D,
  type Canvas2D
} from "./Canvas2D.ts";
import type { DecodedImage } from "../types.ts";

// CONSTANTS
const kPngType = "image/png";
const kBytesPerPixel = 4;

export async function decodeRaster(
  blob: Blob
): Promise<DecodedImage> {
  const decoded = await decodeExact(blob);
  if (decoded !== null) {
    return decoded;
  }

  const { canvas, context } = await decodeWithImageBitmap(blob);
  const { width, height } = canvas;

  return {
    width,
    height,
    data: context.getImageData(0, 0, width, height).data
  };
}

export async function decodeRasterCanvas(
  blob: Blob
): Promise<HTMLCanvasElement> {
  const decoded = await decodeExact(blob);
  if (decoded === null) {
    const { canvas } = await decodeWithImageBitmap(blob);

    return canvas;
  }

  const { width, height, data } = decoded;
  const { canvas, context } = createCanvas2D(width, height);
  const imageData = context.createImageData(width, height);
  imageData.data.set(data);
  context.putImageData(imageData, 0, 0);

  return canvas;
}

async function decodeExact(
  blob: Blob
): Promise<DecodedImage | null> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const decoded = await decodeWithImageDecoder(bytes, blob.type);
  const fallsBackToPng = decoded === null && blob.type === kPngType;
  if (!fallsBackToPng) {
    return decoded;
  }

  try {
    return await decodePng(bytes);
  }
  catch {
    return null;
  }
}

async function decodeWithImageDecoder(
  data: Uint8Array,
  type: string
): Promise<DecodedImage | null> {
  if (typeof ImageDecoder !== "function") {
    return null;
  }

  let decoder: ImageDecoder | undefined;
  try {
    decoder = new ImageDecoder({
      data,
      type,
      colorSpaceConversion: "none",
      preferAnimation: false
    });
    await decoder.completed;
    const { image } = await decoder.decode({ frameIndex: 0 });

    try {
      const width = image.codedWidth;
      const height = image.codedHeight;
      const size = width * height * kBytesPerPixel;
      const options: VideoFrameCopyToOptions = {
        format: "RGBA",
        colorSpace: "srgb"
      };
      if (image.allocationSize(options) !== size) {
        return null;
      }

      const pixels = new Uint8ClampedArray(size);
      await image.copyTo(pixels, options);

      return {
        width,
        height,
        data: pixels
      };
    }
    finally {
      image.close();
    }
  }
  catch {
    return null;
  }
  finally {
    decoder?.close();
  }
}

async function decodeWithImageBitmap(
  blob: Blob
): Promise<Canvas2D> {
  const bitmap = await createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none"
  });

  try {
    const canvas2D = createCanvas2D(bitmap.width, bitmap.height);
    canvas2D.context.drawImage(bitmap, 0, 0);

    return canvas2D;
  }
  finally {
    bitmap.close();
  }
}
