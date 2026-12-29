// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import { PROJECT_SLUG_PATTERN } from "../api.ts";
import { ArchivedProjects } from "./ArchivedProjects.ts";
import { UnknownProjectError } from "./errors/UnknownProjectError.ts";
import {
  clearEmptyFolder,
  folderTaken,
  heldProjects,
  holdsProject,
  projectRoot,
  requireFreeFolder
} from "./projectEntries.ts";
import type {
  FolderFiller,
  ProjectEntry,
  ProjectRegistry,
  RecoveredProject
} from "./ProjectRegistry.ts";

export class ProjectFolder implements ProjectRegistry {
  readonly archives: ArchivedProjects;

  #directory: string;

  constructor(
    directory: string
  ) {
    this.#directory = path.resolve(directory);
    this.archives = new ArchivedProjects(this.#directory);
  }

  async resolve(
    slug: string
  ): Promise<string | null> {
    if (
      !PROJECT_SLUG_PATTERN.test(slug) ||
      !(await fs.readdir(this.#directory)).includes(slug)
    ) {
      return null;
    }
    const root = this.#root(slug);

    return await holdsProject(root) ? root : null;
  }

  async list(): Promise<ProjectEntry[]> {
    const children = await fs.readdir(this.#directory, {
      withFileTypes: true
    });

    return heldProjects(children
      .filter((child) => child.isDirectory() &&
        PROJECT_SLUG_PATTERN.test(child.name))
      .map((child) => {
        return {
          slug: child.name,
          root: this.#root(child.name)
        };
      }));
  }

  async create(
    slug: string,
    fill: FolderFiller
  ): Promise<string> {
    const root = this.#root(slug);
    try {
      await fs.mkdir(root);
    }
    catch (error) {
      throw folderTaken(slug, error);
    }
    await fill(root);

    return root;
  }

  async rename(
    slug: string,
    to: string
  ): Promise<string> {
    const root = await this.#existing(slug);
    const target = this.#root(to);
    await requireFreeFolder(target, to);
    await fs.rename(root, target);

    return target;
  }

  async remove(
    slug: string
  ): Promise<void> {
    await this.archives.remove({
      slug,
      root: await this.#existing(slug)
    });
  }

  async discard(
    slug: string
  ): Promise<void> {
    await fs.rm(await this.#existing(slug), {
      recursive: true,
      maxRetries: 3
    });
  }

  async recover(
    { id, slug }: RecoveredProject,
    fill: FolderFiller
  ): Promise<string> {
    const isFree = await clearEmptyFolder(this.#root(slug));

    return this.create(isFree ? slug : id, fill);
  }

  async #existing(
    slug: string
  ): Promise<string> {
    const root = await this.resolve(slug);
    if (root === null) {
      throw new UnknownProjectError(slug);
    }

    return root;
  }

  #root(
    slug: string
  ): string {
    return projectRoot(this.#directory, slug);
  }
}
