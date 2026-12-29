// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { PROJECT_SLUG_PATTERN } from "../api.ts";
import { ProjectFolderError } from "./errors/ProjectFolderError.ts";
import type { ProjectEntry } from "./ProjectRegistry.ts";

export async function holdsProject(
  root: string
): Promise<boolean> {
  try {
    const stats = await fs.stat(path.join(root, PROJECT_FILE_PATH));

    return stats.isFile();
  }
  catch {
    return false;
  }
}

export async function heldProjects(
  entries: ProjectEntry[]
): Promise<ProjectEntry[]> {
  const held = await Promise.all(
    entries.map((entry) => holdsProject(entry.root))
  );

  return entries
    .filter((_entry, index) => held[index])
    .sort((left, right) => left.slug.localeCompare(right.slug));
}

export function requireSlug(
  slug: string
): void {
  if (!PROJECT_SLUG_PATTERN.test(slug)) {
    throw new ProjectFolderError(`"${slug}" cannot name a project`);
  }
}

export function projectRoot(
  parent: string,
  slug: string
): string {
  requireSlug(slug);

  return path.join(parent, slug);
}

export async function requireFreeFolder(
  root: string,
  slug: string
): Promise<void> {
  if (await folderExists(root)) {
    throw folderTaken(slug);
  }
}

export async function clearEmptyFolder(
  root: string
): Promise<boolean> {
  await fs.rmdir(root).catch(() => undefined);

  return !await folderExists(root);
}

async function folderExists(
  root: string
): Promise<boolean> {
  return fs.lstat(root).then(
    () => true,
    () => false
  );
}

export function isMissingFile(
  error: unknown
): boolean {
  return error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT";
}

export function folderTaken(
  slug: string,
  cause?: unknown
): ProjectFolderError {
  return new ProjectFolderError(`a folder is already named "${slug}"`, cause);
}
