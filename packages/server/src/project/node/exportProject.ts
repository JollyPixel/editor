// Import Third-party Dependencies
import {
  exportAssetArchive,
  type ArchiveBackend
} from "@jolly-pixel/asset-server";
import { AssetServer } from "@jolly-pixel/asset-server/node";
import type { AssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import type { Download } from "../../http/node/Download.ts";
import type { Project } from "./Project.ts";
import { archivedSettings } from "./SettingsArchive.ts";

// CONSTANTS
const kArchiveExtension = ".zip";

export async function exportProject(
  project: Project,
  backend: ArchiveBackend
): Promise<Download> {
  const archive = await exportAssetArchive(backend, {
    project: archivedSettings(project)
  });
  if (!archive.ok) {
    throw archive.val;
  }

  return {
    fileName: `${project.name}${kArchiveExtension}`,
    body: archive.val
  };
}

export async function exportClosedProject(
  project: Project,
  source?: AssetSource
): Promise<Download> {
  await using assets = await AssetServer.open({
    root: project.file.root,
    source,
    ignore: project.assetIgnores(),
    handlers: project.kinds.handlers(),
    backend: {
      compaction: {
        onOpen: false
      }
    }
  });

  return await exportProject(project, assets.backend);
}
