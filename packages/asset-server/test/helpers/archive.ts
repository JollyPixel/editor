// Import Third-party Dependencies
import {
  strToU8,
  zipSync
} from "fflate";

// Import Internal Dependencies
import {
  exportAssetArchive,
  readAssetArchive,
  type AssetArchive
} from "#src/index.ts";
import type { AssetProject } from "./project.ts";

export function zipArchive(
  manifest: unknown,
  entries: Record<string, Uint8Array> = {}
): Uint8Array {
  return zipSync({
    ...entries,
    "bundle.json": strToU8(JSON.stringify(manifest))
  });
}

export async function exportedArchive(
  project: AssetProject,
  root?: string
): Promise<AssetArchive> {
  return readAssetArchive(
    (await exportAssetArchive(project.backend, { root })).unwrap()
  ).unwrap();
}
