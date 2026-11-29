// Import Third-party Dependencies
import { ServerSettings } from "@jolly-pixel/server/node";
import {
  listenBackend,
  type ServeBackendOptions,
  type ServedBackend
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import {
  openWorkspaceProject,
  WORKSPACE_STUDIO
} from "../../node/workspace.ts";

export async function serveBackend(
  options: ServeBackendOptions = {}
): Promise<ServedBackend> {
  const project = await openWorkspaceProject(
    ServerSettings.parse({}),
    {
      inMemory: true
    }
  );

  return listenBackend(project, {
    ...options,
    ...await WORKSPACE_STUDIO.backendFiles()
  });
}
