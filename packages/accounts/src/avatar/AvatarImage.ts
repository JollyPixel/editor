// Import Node.js Dependencies
import { createHash } from "node:crypto";

// Import Third-party Dependencies
import sharp, { type Metadata } from "sharp";

// Import Internal Dependencies
import { InvalidAvatarError } from "./errors/InvalidAvatarError.ts";

// CONSTANTS
export const AVATAR_SIZE_PX = 128;
const kMaxInputPixels = 4_096 * 4_096;
const kWebpQuality = 85;
const kHashLength = 16;
const kAcceptedFormats = new Set(["jpeg", "png", "webp", "gif"]);

export interface StoredAvatar {
  hash: string;
  bytes: Uint8Array;
}

export class AvatarImage implements StoredAvatar {
  static async encode(
    input: Uint8Array
  ): Promise<AvatarImage> {
    try {
      const image = sharp(input, {
        failOn: "error",
        limitInputPixels: kMaxInputPixels
      }).autoOrient();
      const metadata = await image.metadata();
      if (!isAccepted(metadata)) {
        throw new InvalidAvatarError(
          "the avatar is not a PNG, JPEG, WebP, GIF or AVIF image"
        );
      }
      const upscaled = Math.min(metadata.width, metadata.height) < AVATAR_SIZE_PX;

      return new AvatarImage(
        await image
          .resize(AVATAR_SIZE_PX, AVATAR_SIZE_PX, {
            fit: "cover",
            kernel: upscaled ? "nearest" : "lanczos3"
          })
          .webp({ quality: kWebpQuality })
          .toBuffer()
      );
    }
    catch (cause) {
      if (cause instanceof InvalidAvatarError) {
        throw cause;
      }
      throw new InvalidAvatarError(
        "the avatar is not a readable image",
        { cause }
      );
    }
  }

  readonly hash: string;
  readonly bytes: Uint8Array;

  constructor(
    bytes: Uint8Array
  ) {
    this.bytes = bytes;
    this.hash = createHash("sha256")
      .update(bytes)
      .digest("hex")
      .slice(0, kHashLength);
  }
}

function isAccepted(
  metadata: Metadata
): boolean {
  return kAcceptedFormats.has(metadata.format) ||
    (metadata.format === "heif" && metadata.compression === "av1");
}
