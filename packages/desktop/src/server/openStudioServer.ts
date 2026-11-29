// Import Node.js Dependencies
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import {
  JollyServer,
  ProjectHosting
} from "@jolly-pixel/server/node";
import { StudioFiles } from "@jolly-pixel/studio/node/StudioFiles.ts";

// Import Internal Dependencies
import { LocalOwner } from "./LocalOwner.ts";
import { LocalProjects } from "./LocalProjects.ts";
import { PortFile } from "./PortFile.ts";
import type { ServerOptions } from "./protocol.ts";

// CONSTANTS
const kHost = "127.0.0.1";

export interface StudioServer {
  server: JollyServer;
  projects: LocalProjects;
  owner: LocalOwner;
  url: URL;
}

export async function openStudioServer(
  options: ServerOptions,
  onProjectsChanged: () => void
): Promise<StudioServer> {
  const files = new StudioFiles(installedStudio());
  const hosting = ProjectHosting.list(options.state, options.folder);
  const server = await JollyServer.open({
    hosting,
    openProject: (root) => files.openProject(root),
    shell: files.shell,
    backend: {
      ...await files.backendFiles(),
      accounts: {
        masterPassword: randomBytes(32).toString("base64url")
      }
    }
  });
  hosting.registry.on("changed", onProjectsChanged);

  try {
    return {
      server,
      projects: new LocalProjects({
        list: hosting.registry,
        host: server.projects,
        openProject: (root) => files.openProject(root)
      }),
      owner: new LocalOwner(server.accounts),
      url: await new PortFile(options.portFile).listen(
        (port) => server.listen(port, kHost)
      )
    };
  }
  catch (error) {
    await server[Symbol.asyncDispose]();

    throw error;
  }
}

function installedStudio(): string {
  return path.dirname(
    fileURLToPath(import.meta.resolve("@jolly-pixel/studio/package.json"))
  );
}
