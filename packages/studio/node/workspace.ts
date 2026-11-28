// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type { ProjectFileOpenOptions } from "@jolly-pixel/asset-server/node";
import type {
  Project,
  ServerSettings
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { StudioFiles } from "./StudioFiles.ts";

export const WORKSPACE_STUDIO = new StudioFiles(
  path.join(import.meta.dirname, "..")
);

export function openWorkspaceProject(
  settings: ServerSettings,
  options: ProjectFileOpenOptions = {}
): Promise<Project> {
  return WORKSPACE_STUDIO.openProject(
    settings.projectRoot(WORKSPACE_STUDIO.root),
    options
  );
}
