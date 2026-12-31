// Import Node.js Dependencies
import assert from "node:assert/strict";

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
import { StudioClients } from "../../src/api/StudioClients.ts";

// CONSTANTS
export const PASSWORD = "correct horse";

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

export async function signIn(
  backend: ServedBackend,
  username: string
): Promise<StudioClients> {
  const page = backend.browser();
  const { status } = await page.client.register(username, PASSWORD);
  assert.equal(status, "active");

  return StudioClients.at(backend.url, {
    fetch: page.fetch,
    confirm: () => page.client.confirm(PASSWORD)
  });
}
