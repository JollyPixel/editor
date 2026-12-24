// Import Third-party Dependencies
import sharp from "sharp";

export async function solidPng(
  width = 8,
  height = 8,
  background = "#ff0000"
): Promise<Uint8Array<ArrayBuffer>> {
  const image = sharp({
    create: {
      width,
      height,
      channels: 3,
      background
    }
  });

  return new Uint8Array(await image.png().toBuffer());
}
