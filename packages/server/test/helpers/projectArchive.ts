// Import Third-party Dependencies
import {
  ASSET_ARCHIVE_MANIFEST_PATH,
  ASSET_ARCHIVE_VERSION
} from "@jolly-pixel/asset-server";
import {
  strToU8,
  zipSync
} from "fflate";

export function projectArchive(
  project: object
): Uint8Array<ArrayBuffer> {
  return zipSync({
    [ASSET_ARCHIVE_MANIFEST_PATH]: strToU8(JSON.stringify({
      version: ASSET_ARCHIVE_VERSION,
      assets: [],
      missing: [],
      project
    }))
  });
}
