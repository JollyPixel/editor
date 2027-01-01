// Import Third-party Dependencies
import type { Logger } from "@jolly-pixel/network";
import { Mutex } from "@openally/mutex";

// Import Internal Dependencies
import type { Download } from "../../http/node/Download.ts";
import type {
  ArchivedProject,
  ArchivedProjects
} from "./ArchivedProjects.ts";
import { ProjectUnavailableError } from "./errors/ProjectUnavailableError.ts";
import type { ProjectIds } from "./ProjectIds.ts";
import type { ProjectEntry } from "./ProjectRegistry.ts";

// CONSTANTS
const kPurgeIntervalMs = 24 * 60 * 60_000;

export interface HostedArchivesOptions {
  projects: ArchivedProjects;
  ids: ProjectIds;
  /**
   * Exports the closed project at a root.
   */
  export: (root: string) => Promise<Download>;
  /**
   * Told the slug of each project taken out of the archives.
   */
  restored: (slug: string) => Promise<void>;
  /**
   * Told the id of a project removed for good that nothing else holds. When it
   * rejects, the next purge tells it again.
   */
  forget: (projectId: string) => Promise<void>;
  logger: Logger;
}

export class HostedArchives implements AsyncDisposable {
  #projects: ArchivedProjects;
  #ids: ProjectIds;
  #export: HostedArchivesOptions["export"];
  #restored: HostedArchivesOptions["restored"];
  #forget: HostedArchivesOptions["forget"];
  #logger: Logger;
  #changes = new Mutex({ concurrency: 1 });
  #purgeTimer: ReturnType<typeof setInterval> | undefined;

  constructor(
    options: HostedArchivesOptions
  ) {
    this.#projects = options.projects;
    this.#ids = options.ids;
    this.#export = options.export;
    this.#restored = options.restored;
    this.#forget = options.forget;
    this.#logger = options.logger;
  }

  startPurge(): void {
    clearInterval(this.#purgeTimer);
    this.#purgeTimer = setInterval(
      () => void this.#purgeInBackground(),
      kPurgeIntervalMs
    );
    this.#purgeTimer.unref();
    void this.#purgeInBackground();
  }

  list(): Promise<ArchivedProject[]> {
    return this.#projects.list();
  }

  archive(
    entry: ProjectEntry
  ): Promise<void> {
    return this.#projects.archive(entry);
  }

  async expire(
    id: string
  ): Promise<void> {
    using _free = await this.#changes.acquire();
    await this.#projects.expire(await this.#projects.find(id));
  }

  async restore(
    id: string,
    slug: string
  ): Promise<void> {
    using _free = await this.#changes.acquire();
    await this.#projects.restore(await this.#projects.find(id), slug);
    await this.#restored(slug);
  }

  async export(
    id: string
  ): Promise<Download> {
    using _free = await this.#changes.acquire();
    const archive = await this.#projects.find(id);
    try {
      return await this.#export(this.#projects.root(archive));
    }
    catch (error) {
      throw new ProjectUnavailableError(archive.slug, error);
    }
  }

  async purge(): Promise<void> {
    using _free = await this.#changes.acquire();
    const now = Date.now();
    const { readable, unreadable } = await this.#projects.records();
    for (const { id, error } of unreadable) {
      this.#logger
        .withMetadata({ archive: id })
        .withError(error)
        .error("archive not read");
    }
    for (const archive of readable) {
      if (
        archive.expiresAt === null ||
        Date.parse(archive.expiresAt) > now
      ) {
        continue;
      }
      try {
        await this.#remove(archive);
      }
      catch (error) {
        this.#logger
          .withMetadata({
            project: archive.slug,
            archive: archive.id
          })
          .withError(error)
          .error("expired project not removed");
      }
    }
  }

  async [Symbol.asyncDispose](): Promise<void> {
    clearInterval(this.#purgeTimer);
    using _free = await this.#changes.acquire();
  }

  async #remove(
    archive: ArchivedProject
  ): Promise<void> {
    const { projectId } = archive;
    await this.#projects.removeFolder(archive);
    if (
      projectId !== null &&
      !await this.#ids.hosted(projectId) &&
      !await this.#projects.holds(projectId)
    ) {
      await this.#forget(projectId);
    }
    await this.#projects.removeRecord(archive);
  }

  async #purgeInBackground(): Promise<void> {
    try {
      await this.purge();
    }
    catch (error) {
      this.#logger.withError(error).error("archives not purged");
    }
  }
}
