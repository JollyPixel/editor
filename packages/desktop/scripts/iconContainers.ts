// CONSTANTS
const kIcoHeader = 6;
const kIcoEntry = 16;
const kIcoMaxSize = 256;
const kIcnsHeader = 8;
const kIcnsTypes = new Map([
  [16, "icp4"],
  [32, "icp5"],
  [64, "icp6"],
  [128, "ic07"],
  [256, "ic08"],
  [512, "ic09"],
  [1024, "ic10"]
]);

export interface IconImage {
  size: number;
  png: Buffer;
}

export function packIco(
  images: Array<IconImage>
): Buffer {
  const header = Buffer.alloc(kIcoHeader + (kIcoEntry * images.length));
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = header.length;
  for (const [index, { size, png }] of images.entries()) {
    if (!Number.isInteger(size) || size < 1 || size > kIcoMaxSize) {
      throw new RangeError(`An ICO image is 1 to 256 pixels wide, got ${size}.`);
    }

    const entry = kIcoHeader + (kIcoEntry * index);
    header.writeUInt8(size % kIcoMaxSize, entry);
    header.writeUInt8(size % kIcoMaxSize, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }

  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

export function packIcns(
  images: Array<IconImage>
): Buffer {
  const chunks = images.map(({ size, png }) => {
    const type = kIcnsTypes.get(size);
    if (type === undefined) {
      throw new RangeError(
        `An ICNS image is one of ${[...kIcnsTypes.keys()].join(", ")} pixels wide, got ${size}.`
      );
    }

    const chunk = Buffer.alloc(kIcnsHeader);
    chunk.write(type, 0, "ascii");
    chunk.writeUInt32BE(kIcnsHeader + png.length, 4);

    return Buffer.concat([chunk, png]);
  });
  const header = Buffer.alloc(kIcnsHeader);
  header.write("icns", 0, "ascii");
  header.writeUInt32BE(
    chunks.reduce((length, chunk) => length + chunk.length, kIcnsHeader),
    4
  );

  return Buffer.concat([header, ...chunks]);
}
