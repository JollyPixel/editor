// Import Node.js Dependencies
import { EventEmitter } from "node:events";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { writeFileAtomic } from "@openally/atomic-fs";
import { Mutex } from "@openally/mutex";
import * as z from "zod";

// Import Internal Dependencies
import { PROJECT_SLUG_PATTERN } from "../api.ts";
import { ProjectFolderError } from "./errors/ProjectFolderError.ts";
import { UnknownProjectError } from "./errors/UnknownProjectError.ts";
import {
  clearEmptyFolder,
  folderTaken,
  heldProjects,
  holdsProject,
  isMissingFile,
  projectRoot,
  requireSlug
} from "./projectEntries.ts";
import type {
  FolderFiller,
  ProjectEntry,
  ProjectRegistry,
  RecoveredProject
} from "./ProjectRegistry.ts";

// CONSTANTS
const kSlugMaxLength = 64;
const kFallbackSlug = "project";
const kListSchema = z.object({
  version: z.literal(1),
  projects: z.array(z.object({
    slug: z.string().regex(PROJECT_SLUG_PATTERN),
    root: z.string()
  }))
});

export interface ProjectListOptions {
  /**
   * JSON file listing the project folders, created on the first change.
   */
  file: string;
  /**
   * Folder that receives the created projects.
   */
  folder: string;
}

export interface ProjectListEvents {
  changed: [];
}

export class ProjectList extends EventEmitter<ProjectListEvents>
  implements ProjectRegistry {
  readonly archives = null;

  #file: string;
  #folder: string;
  #changes = new Mutex({ concurrency: 1 });

  constructor(
    options: ProjectListOptions
  ) {
    super();
    this.#file = path.resolve(options.file);
    this.#folder = path.resolve(options.folder);
  }

  async resolve(
    slug: string
  ): Promise<string | null> {
    const entry = (await readList(this.#file)).find(
      (listed) => listed.slug === slug
    );

    return entry !== undefined && await holdsProject(entry.root) ?
      entry.root :
      null;
  }

  async list(): Promise<ProjectEntry[]> {
    return heldProjects(await readList(this.#file));
  }

  async add(
    root: string
  ): Promise<ProjectEntry> {
    const resolved = path.resolve(root);
    if (!await holdsProject(resolved)) {
      throw new ProjectFolderError(`"${resolved}" holds no project`);
    }

    return this.#change((entries) => listRoot(entries, resolved));
  }

  async createAt(
    root: string,
    fill: FolderFiller
  ): Promise<ProjectEntry> {
    const resolved = path.resolve(root);

    return this.#change(async(entries) => {
      await fs.mkdir(resolved, { recursive: true });
      if ((await fs.readdir(resolved)).length > 0) {
        throw new ProjectFolderError(
          `"${resolved}" already holds files: add it as a project folder instead`
        );
      }
      await fill(resolved);

      return listRoot(entries, resolved);
    });
  }

  async create(
    slug: string,
    fill: FolderFiller
  ): Promise<string> {
    const root = projectRoot(this.#folder, slug);

    return this.#change(async(entries) => {
      requireFreeSlug(entries, slug);
      await fs.mkdir(this.#folder, { recursive: true });
      try {
        await fs.mkdir(root);
      }
      catch (error) {
        throw folderTaken(slug, error);
      }
      await fill(root);
      entries.push({
        slug,
        root
      });

      return root;
    });
  }

  async rename(
    slug: string,
    to: string
  ): Promise<string> {
    requireSlug(to);

    return this.#change((entries) => {
      const index = listedIndex(entries, slug);
      requireFreeSlug(entries.filter((_entry, at) => at !== index), to);
      const { root } = entries[index];
      entries[index] = {
        slug: to,
        root
      };

      return root;
    });
  }

  async remove(
    slug: string
  ): Promise<void> {
    await this.#change((entries) => {
      entries.splice(listedIndex(entries, slug), 1);
    });
  }

  discard(
    slug: string
  ): Promise<void> {
    return this.remove(slug);
  }

  async recover(
    { id, slug }: RecoveredProject,
    fill: FolderFiller
  ): Promise<string> {
    const isFree = !slugTaken(await readList(this.#file), slug) &&
      await clearEmptyFolder(projectRoot(this.#folder, slug));

    return this.create(isFree ? slug : id, fill);
  }

  async #change<TResult>(
    apply: (entries: ProjectEntry[]) => TResult | Promise<TResult>
  ): Promise<TResult> {
    using _free = await this.#changes.acquire();
    const entries = await readList(this.#file);
    const result = await apply(entries);
    await writeList(this.#file, entries);
    this.emit("changed");

    return result;
  }
}

async function readList(
  file: string
): Promise<ProjectEntry[]> {
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  }
  catch (error) {
    if (isMissingFile(error)) {
      return [];
    }

    throw error;
  }

  try {
    return kListSchema.parse(JSON.parse(text)).projects;
  }
  catch (error) {
    throw new ProjectFolderError(`"${file}" is not a project list`, error);
  }
}

async function writeList(
  file: string,
  entries: ProjectEntry[]
): Promise<void> {
  const data = kListSchema.parse({
    version: 1,
    projects: entries
  });
  await writeFileAtomic(file, `${JSON.stringify(data, null, 2)}\n`, {
    mkdir: true
  });
}

function listRoot(
  entries: ProjectEntry[],
  root: string
): ProjectEntry {
  const listed = entries.find((entry) => entry.root === root);
  if (listed !== undefined) {
    return listed;
  }
  const entry = {
    slug: freeSlug(entries, path.basename(root)),
    root
  };
  entries.push(entry);

  return entry;
}

function listedIndex(
  entries: ProjectEntry[],
  slug: string
): number {
  const index = entries.findIndex((entry) => entry.slug === slug);
  if (index === -1) {
    throw new UnknownProjectError(slug);
  }

  return index;
}

function requireFreeSlug(
  entries: ProjectEntry[],
  slug: string
): void {
  if (slugTaken(entries, slug)) {
    throw new ProjectFolderError(`a project is already named "${slug}"`);
  }
}

function slugTaken(
  entries: ProjectEntry[],
  slug: string
): boolean {
  const folded = slug.toLowerCase();

  return entries.some((entry) => entry.slug.toLowerCase() === folded);
}

function freeSlug(
  entries: ProjectEntry[],
  folderName: string
): string {
  const cleaned = folderName
    .replaceAll(/[^\w.-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .replace(/-+$/, "")
    .slice(0, kSlugMaxLength);
  const base = cleaned === "" ? kFallbackSlug : cleaned;
  let slug = base;
  for (let suffix = 2; slugTaken(entries, slug); suffix++) {
    const tail = `-${suffix}`;
    slug = `${base.slice(0, kSlugMaxLength - tail.length)}${tail}`;
  }

  return slug;
}
