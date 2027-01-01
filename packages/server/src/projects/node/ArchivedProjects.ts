// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { ProjectFile } from "@jolly-pixel/asset-server/node";
import { STATE_DIRECTORY } from "@jolly-pixel/asset-source";
import { writeFileAtomic } from "@openally/atomic-fs";
import * as z from "zod";

// Import Internal Dependencies
import { Project } from "../../project/node/Project.ts";
import {
  ARCHIVE_RETENTION_DAYS,
  PROJECT_SLUG_PATTERN
} from "../api.ts";
import { ProjectFolderError } from "./errors/ProjectFolderError.ts";
import { UnknownArchiveError } from "./errors/UnknownArchiveError.ts";
import {
  holdsProject,
  isMissingFile,
  projectRoot,
  requireFreeFolder
} from "./projectEntries.ts";
import type { ProjectEntry } from "./ProjectRegistry.ts";

// CONSTANTS
const kArchivesFolder = "archives";
const kRecordFile = "archive.json";
const kRetentionMs = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60_000;
const kVersion = 1;
const kRecordSchema = z.object({
  version: z.literal(kVersion),
  slug: z.string().regex(PROJECT_SLUG_PATTERN),
  projectId: z.string().nullable(),
  archivedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime().nullable()
});

type ArchiveRecord = Omit<z.infer<typeof kRecordSchema>, "version">;

export interface ArchivedProject extends ArchiveRecord {
  id: string;
}

export interface UnreadableArchive {
  id: string;
  error: unknown;
}

export interface ArchiveRecords {
  readable: ArchivedProject[];
  unreadable: UnreadableArchive[];
}

export class ArchivedProjects {
  #projects: string;
  #directory: string;

  constructor(
    projects: string
  ) {
    this.#projects = path.resolve(projects);
    this.#directory = path.join(
      this.#projects,
      STATE_DIRECTORY,
      kArchivesFolder
    );
  }

  async list(): Promise<ArchivedProject[]> {
    const { readable } = await this.records();
    const held = await Promise.all(
      readable.map((archive) => holdsProject(this.root(archive)))
    );

    return readable
      .filter((_archive, index) => held[index])
      .sort((left, right) => right.archivedAt.localeCompare(left.archivedAt));
  }

  async records(): Promise<ArchiveRecords> {
    const unreadable: UnreadableArchive[] = [];
    const archives = await Promise.all(
      (await this.#ids()).map((id) => this.#read(id).catch((error: unknown) => {
        unreadable.push({ id, error });

        return null;
      }))
    );

    return {
      readable: archives.filter((archive) => archive !== null),
      unreadable
    };
  }

  async find(
    id: string
  ): Promise<ArchivedProject> {
    const archive = (await this.list()).find((listed) => listed.id === id);
    if (archive === undefined) {
      throw new UnknownArchiveError(id);
    }

    return archive;
  }

  async holds(
    projectId: string
  ): Promise<boolean> {
    for (const id of await this.#ids()) {
      const archive = await this.#read(id);
      if (
        archive !== null &&
        await holdsProject(this.root(archive)) &&
        await this.#projectId(archive) === projectId
      ) {
        return true;
      }
    }

    return false;
  }

  root(
    archive: ArchivedProject
  ): string {
    return projectRoot(path.join(this.#directory, archive.id), archive.slug);
  }

  archive(
    entry: ProjectEntry
  ): Promise<void> {
    return this.#add(entry, null);
  }

  remove(
    entry: ProjectEntry
  ): Promise<void> {
    return this.#add(entry, retentionEnd());
  }

  async expire(
    archive: ArchivedProject
  ): Promise<void> {
    if (archive.expiresAt === null) {
      await this.#write({
        ...archive,
        expiresAt: retentionEnd()
      });
    }
  }

  async restore(
    archive: ArchivedProject,
    slug: string
  ): Promise<void> {
    const target = projectRoot(this.#projects, slug);
    await requireFreeFolder(target, slug);
    await fs.rename(this.root(archive), target);
    await this.removeRecord(archive);
  }

  async removeFolder(
    archive: ArchivedProject
  ): Promise<void> {
    await fs.rm(this.root(archive), {
      recursive: true,
      force: true,
      maxRetries: 3
    });
  }

  async removeRecord(
    archive: ArchivedProject
  ): Promise<void> {
    await fs.rm(this.#recordFile(archive.id), { force: true });
    await fs.rmdir(path.join(this.#directory, archive.id))
      .catch(() => undefined);
  }

  async #add(
    entry: ProjectEntry,
    expiresAt: string | null
  ): Promise<void> {
    const archive: ArchivedProject = {
      id: randomUUID(),
      slug: entry.slug,
      projectId: await readProjectId(entry.root).catch(() => null),
      archivedAt: new Date().toISOString(),
      expiresAt
    };
    await this.#write(archive);
    try {
      await fs.rename(entry.root, this.root(archive));
    }
    catch (error) {
      await this.removeRecord(archive);

      throw error;
    }
  }

  async #projectId(
    archive: ArchivedProject
  ): Promise<string | null> {
    return archive.projectId ?? readProjectId(this.root(archive));
  }

  async #ids(): Promise<string[]> {
    try {
      const children = await fs.readdir(this.#directory, {
        withFileTypes: true
      });

      return children
        .filter((child) => child.isDirectory())
        .map((child) => child.name);
    }
    catch (error) {
      if (isMissingFile(error)) {
        return [];
      }

      throw error;
    }
  }

  async #read(
    id: string
  ): Promise<ArchivedProject | null> {
    const file = this.#recordFile(id);
    try {
      const { version: _version, ...record } = kRecordSchema.parse(
        JSON.parse(await fs.readFile(file, "utf8"))
      );

      return {
        id,
        ...record
      };
    }
    catch (error) {
      if (isMissingFile(error)) {
        return null;
      }

      throw new ProjectFolderError(`"${file}" is not an archive record`, error);
    }
  }

  async #write(
    archive: ArchivedProject
  ): Promise<void> {
    const { id, ...record } = archive;
    const data = {
      version: kVersion,
      ...record
    };
    await writeFileAtomic(
      this.#recordFile(id),
      `${JSON.stringify(data, null, 2)}\n`,
      { mkdir: true }
    );
  }

  #recordFile(
    id: string
  ): string {
    return path.join(this.#directory, id, kRecordFile);
  }
}

function retentionEnd(): string {
  return new Date(Date.now() + kRetentionMs).toISOString();
}

async function readProjectId(
  root: string
): Promise<string | null> {
  return Project.findId(await ProjectFile.read(root));
}
