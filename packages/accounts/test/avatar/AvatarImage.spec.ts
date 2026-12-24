// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import sharp from "sharp";

// Import Internal Dependencies
import { solidPng } from "../helpers/solidPng.ts";
import {
  AVATAR_SIZE_PX,
  AvatarImage
} from "#src/node.ts";
import { InvalidAvatarError } from "#src/index.ts";

// CONSTANTS
const kChannelTolerance = 24;

describe("AvatarImage.encode", () => {
  test("crops any accepted format to a square WebP without its metadata", async() => {
    const image = sharp(await solidPng(400, 200)).withExif({
      IFD0: {
        Copyright: "Alice"
      }
    });

    for (const format of ["png", "jpeg", "webp", "gif", "avif"] as const) {
      const { bytes } = await AvatarImage.encode(await image.clone().toFormat(format).toBuffer());
      const metadata = await sharp(bytes).metadata();

      assert.deepEqual(
        [metadata.format, metadata.width, metadata.height, metadata.exif],
        ["webp", AVATAR_SIZE_PX, AVATAR_SIZE_PX, undefined],
        format
      );
    }
  });

  test("keeps the pixels of a small image sharp", async() => {
    const twoColumns = sharp(Buffer.from([255, 0, 0, 0, 0, 255]), {
      raw: {
        width: 2,
        height: 1,
        channels: 3
      }
    });
    const avatar = await AvatarImage.encode(await twoColumns.png().toBuffer());
    const { data, info } = await sharp(avatar.bytes)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const nearEdge = (AVATAR_SIZE_PX / 2) - 3;
    const offset = ((AVATAR_SIZE_PX / 2) * info.width + nearEdge) * info.channels;

    assert.ok(data[offset] > 255 - kChannelTolerance, `red is ${data[offset]}`);
    assert.ok(data[offset + 2] < kChannelTolerance, `blue is ${data[offset + 2]}`);
  });

  test("names the same image with the same hash", async() => {
    const image = await solidPng(64, 64);
    const { hash } = await AvatarImage.encode(image);

    assert.match(hash, /^[0-9a-f]{16}$/);
    assert.equal((await AvatarImage.encode(image)).hash, hash);
  });

  test("refuses other formats and bytes that are not an image", async() => {
    const encoder = new TextEncoder();
    const unaccepted = "the avatar is not a PNG, JPEG, WebP, GIF or AVIF image";

    for (const [image, message] of [
      [encoder.encode("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\"/>"), unaccepted],
      [await sharp(await solidPng()).tiff().toBuffer(), unaccepted],
      [encoder.encode("not an image"), "the avatar is not a readable image"]
    ] as const) {
      await assert.rejects(
        AvatarImage.encode(image),
        (error) => error instanceof InvalidAvatarError && error.message === message
      );
    }
  });
});
