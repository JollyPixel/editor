// Import Node.js Dependencies
import path from "node:path";
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import { PORTS } from "@jolly-pixel/e2e";
import {
  JollyServer,
  ProjectHosting,
  ServerSettings
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import {
  openWorkspaceProject,
  WORKSPACE_STUDIO
} from "../../node/workspace.ts";
import { E2E_BACKEND_OPTIONS } from "../../vite/e2eBackend.ts";

const { values: args } = parseArgs({
  options: {
    port: { type: "string", default: String(PORTS.studio) },
    shell: { type: "string", default: WORKSPACE_STUDIO.shell },
    compression: { type: "boolean", default: false }
  }
});

const project = await openWorkspaceProject(
  ServerSettings.parse(process.env),
  {
    inMemory: true
  }
);
const server = await JollyServer.open({
  hosting: ProjectHosting.single(project.file.root),
  openProject: async() => project,
  shell: path.resolve(args.shell),
  compression: args.compression,
  backend: {
    inMemory: true,
    ...await WORKSPACE_STUDIO.backendFiles(),
    ...E2E_BACKEND_OPTIONS
  }
});
console.info(`Serving ${args.shell} on ${await server.listen(Number(args.port), "localhost")}`);
