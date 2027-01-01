// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Import Third-party Dependencies
import { createServer } from "vite";
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import { PORTS } from "@jolly-pixel/e2e";
import {
  DEFAULT_ACCESS,
  PROJECTS_FOLDER_ENV,
  type ProjectAccessData
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { STUDIO_PROJECT_FILE } from "../../../node/projectTemplate.ts";
import { WORKSPACE_STUDIO } from "../../../node/workspace.ts";
import {
  FOREST_DESCRIPTION,
  SEEDED_PROJECTS
} from "./seededProjects.ts";

// CONSTANTS
const kCacheDir = path.join("node_modules", ".vite-e2e-projects");

const folder = await fs.mkdtemp(path.join(os.tmpdir(), "studio-e2e-projects-"));
const castleId = randomUUID();
await writeProject(SEEDED_PROJECTS.castle, castleId, {
  join: "open"
});
await writeProject(SEEDED_PROJECTS.copy, castleId, {
  join: "open"
});
await writeProject(SEEDED_PROJECTS.forest, randomUUID(), {
  join: "request",
  guests: false,
  listed: true,
  description: FOREST_DESCRIPTION
});
await writeProject(SEEDED_PROJECTS.garden, randomUUID(), {
  join: "invite",
  guests: true,
  listed: true
});

process.env[PROJECTS_FOLDER_ENV] = folder;
const server = await createServer({
  root: WORKSPACE_STUDIO.root,
  mode: "e2e",
  cacheDir: kCacheDir,
  server: {
    port: PORTS.studioProjects
  }
});
await server.listen();
server.printUrls();

async function writeProject(
  slug: string,
  id: string,
  access: Partial<ProjectAccessData>
): Promise<void> {
  const file = path.join(folder, slug, PROJECT_FILE_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({
    ...STUDIO_PROJECT_FILE,
    id,
    access: {
      ...DEFAULT_ACCESS,
      defaultRole: "member",
      ...access
    }
  }));
}
