// Import Third-party Dependencies
import {
  Err,
  Ok,
  type Result
} from "@openally/result";

// Import Internal Dependencies
import {
  ASSET_ARCHIVE_MANIFEST_PATH,
  type AssetArchive,
  type AssetArchiveAsset
} from "./AssetArchive.ts";
import type { ArchiveLimits } from "./ArchiveLimits.ts";
import {
  ArchiveBudget,
  resolveArchiveLimits
} from "./format/ArchiveBudget.ts";
import { ArchiveFiles } from "./format/ArchiveFiles.ts";
import { parseArchiveManifest } from "./format/ArchiveManifest.ts";
import { AssetArchiveError } from "./errors/AssetArchiveError.ts";

export function readAssetArchive(
  bytes: Uint8Array,
  limits: ArchiveLimits = {}
): Result<AssetArchive, AssetArchiveError> {
  const unzipped = ArchiveFiles.unzip(
    bytes,
    new ArchiveBudget(resolveArchiveLimits(limits))
  );
  if (!unzipped.ok) {
    return unzipped;
  }

  const files = unzipped.val;
  const manifestBytes = files.take(ASSET_ARCHIVE_MANIFEST_PATH);
  if (manifestBytes === undefined) {
    const error = new AssetArchiveError(
      "manifest-missing",
      `Archive has no "${ASSET_ARCHIVE_MANIFEST_PATH}".`
    );

    return Err(error);
  }

  const manifest = parseArchiveManifest(manifestBytes);
  if (!manifest.ok) {
    return manifest;
  }

  const assets: AssetArchiveAsset[] = [];
  for (const entry of manifest.val.assets) {
    const data = files.take(entry.path);
    if (data === undefined) {
      const error = new AssetArchiveError(
        "missing-entry",
        `Archive has no entry "${entry.path}".`,
        { assetId: entry.id }
      );

      return Err(error);
    }
    const partData = new Map<string, Uint8Array>();
    for (const partId of entry.parts ?? []) {
      const part = files.takePart(entry.path, partId);
      if (part === undefined) {
        const error = new AssetArchiveError(
          "missing-entry",
          `Archive has no part "${partId}" of "${entry.path}".`,
          { assetId: entry.id }
        );

        return Err(error);
      }
      partData.set(partId, part);
    }
    assets.push({
      ...entry,
      data,
      ...(entry.parts === undefined ? {} : { partData })
    });
  }

  const unexpected = files.firstUntaken();
  if (unexpected !== undefined) {
    const error = new AssetArchiveError(
      "unexpected-entry",
      `Archive entry "${unexpected}" is not listed in the manifest.`
    );

    return Err(error);
  }

  const { root, missing, project } = manifest.val;

  return Ok({
    root,
    assets,
    missing,
    ...(project === undefined ? {} : { project })
  });
}
