// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import sharp from "sharp";

// Import Internal Dependencies
import {
  packIcns,
  packIco,
  type IconImage
} from "./iconContainers.ts";

// CONSTANTS
const kAssets = path.join(import.meta.dirname, "..", "assets");
const kDensity = 600;
const kSmallUpTo = 32;
const kWindowSize = 512;
const kIcoSizes = [16, 24, 32, 48, 64, 128, 256];
const kIcnsSizes = [16, 32, 64, 128, 256, 512, 1024];

const full = await fs.readFile(path.join(kAssets, "icon.svg"));
const small = await fs.readFile(path.join(kAssets, "icon-small.svg"));

const [windowIcon, ico, icns] = await Promise.all([
  render(kWindowSize),
  Promise.all(kIcoSizes.map(render)),
  Promise.all(kIcnsSizes.map(render))
]);
await Promise.all([
  fs.writeFile(path.join(kAssets, "icon.png"), windowIcon.png),
  fs.writeFile(path.join(kAssets, "icon.ico"), packIco(ico)),
  fs.writeFile(path.join(kAssets, "icon.icns"), packIcns(icns))
]);

async function render(
  size: number
): Promise<IconImage> {
  const png = await sharp(size <= kSmallUpTo ? small : full, { density: kDensity })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();

  return {
    size,
    png
  };
}
