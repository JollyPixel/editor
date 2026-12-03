// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import type { RunMode } from "@jolly-pixel/e2e";
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import {
  PROJECT_ROOT_ENV,
  PROJECTS_FOLDER_ENV
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { STUDIO_PROJECT_FILE } from "../../node/projectTemplate.ts";

// CONSTANTS
const kDevProjectsDir = "projects";
const kStarterProject = "playground";

export type Environment = Record<string, string | undefined>;

export async function devEnvironment(
  env: Environment,
  mode: RunMode,
  studioRoot: string
): Promise<Environment> {
  if (
    !mode.serve ||
    mode.e2e ||
    env[PROJECT_ROOT_ENV] !== undefined ||
    env[PROJECTS_FOLDER_ENV] !== undefined
  ) {
    return env;
  }

  await createDevProjects(path.join(studioRoot, kDevProjectsDir));

  return {
    ...env,
    [PROJECTS_FOLDER_ENV]: kDevProjectsDir
  };
}

async function createDevProjects(
  directory: string
): Promise<void> {
  try {
    await fs.mkdir(directory);
  }
  catch (error) {
    if (isAlreadyThere(error)) {
      return;
    }

    throw error;
  }

  const file = path.join(directory, kStarterProject, PROJECT_FILE_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(STUDIO_PROJECT_FILE, null, 2));
}

function isAlreadyThere(
  error: unknown
): boolean {
  return error instanceof Error && "code" in error && error.code === "EEXIST";
}
