// Import Third-party Dependencies
import type { Account } from "@jolly-pixel/accounts";
import type {
  AssetArchive,
  AssetSeedMap
} from "@jolly-pixel/asset-server";
import { ProjectFile } from "@jolly-pixel/asset-server/node";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import type { Logger } from "@jolly-pixel/network";

// Import Internal Dependencies
import type {
  ProjectAccessSummary,
  ProjectRemoval
} from "../api.ts";
import { exportClosedProject } from "../../project/node/exportProject.ts";
import { Project } from "../../project/node/Project.ts";
import { ProjectAccess } from "../../project/node/ProjectAccess.ts";
import type { ProjectArchive } from "../../project/node/ProjectArchive.ts";
import type { ShellPackages } from "../../project/node/ShellPackages.ts";
import type { ProjectStorage } from "../../storage/node/ProjectStorage.ts";
import { HostedArchives } from "./HostedArchives.ts";
import { ProjectUnavailableError } from "./errors/ProjectUnavailableError.ts";
import { ProjectFolderError } from "./errors/ProjectFolderError.ts";
import { UnknownProjectError } from "./errors/UnknownProjectError.ts";
import {
  OpenProjects,
  type ProjectLease
} from "./OpenProjects.ts";
import { ProjectIds } from "./ProjectIds.ts";
import { ProjectRecords } from "./ProjectRecords.ts";
import type {
  ProjectEntry,
  ProjectRegistry
} from "./ProjectRegistry.ts";

export interface HostedBackend extends AsyncDisposable {
  readonly archive: ProjectArchive;
}

export interface ProjectStartOptions {
  /**
   * Seeds an empty project.
   */
  seed: AssetSeedMap | undefined;
  /**
   * Closes the project, which opens again when it is next acquired.
   */
  restart: () => Promise<void>;
}

export interface HostedProjectsOptions<TBackend extends HostedBackend> {
  registry: ProjectRegistry;
  /**
   * Opens the project found at a root of the registry.
   */
  openProject: (root: string) => Promise<Project>;
  /**
   * Starts the back-end of an opened project.
   */
  start: (
    project: Project,
    options: ProjectStartOptions
  ) => Promise<TBackend>;
  seed?: AssetSeedMap;
  /**
   * Packages a project may list. A project listing another does not open.
   * @default every package
   */
  shellPackages?: ShellPackages;
  /**
   * Where projects are kept. The export of an archived project then rebuilds
   * its assets from its event log.
   * @default the project root
   */
  storage?: ProjectStorage;
  /**
   * @default DEFAULT_PROJECT_IDLE_MS
   */
  idleMs?: number | null;
  /**
   * Told the id of each project removed for good, failed imports included.
   */
  forget: (projectId: string) => Promise<void>;
  logger: Logger;
}

export interface ProjectStatus extends ProjectEntry {
  id: string | null;
  access: ProjectAccessSummary | null;
  unavailable: string | null;
}

export interface ProjectHost {
  statuses(): Promise<ProjectStatus[]>;
  remove(slug: string): Promise<void>;
}

export class HostedProjects<TBackend extends HostedBackend>
implements ProjectHost, AsyncDisposable {
  #registry: ProjectRegistry;
  #openProject: (root: string) => Promise<Project>;
  #start: HostedProjectsOptions<TBackend>["start"];
  #seed: AssetSeedMap | undefined;
  #shellPackages: ShellPackages | undefined;
  #forget: HostedProjectsOptions<TBackend>["forget"];
  #ids: ProjectIds;
  #records: ProjectRecords | undefined;
  #opened: OpenProjects<TBackend>;
  #archives: HostedArchives | null;
  #unseeded = new Set<string>();
  #fitted = new Map<string, string>();
  #logger: Logger;

  constructor(
    options: HostedProjectsOptions<TBackend>
  ) {
    const { logger } = options;
    this.#logger = logger;
    this.#registry = options.registry;
    this.#openProject = options.openProject;
    this.#start = options.start;
    this.#seed = options.seed;
    this.#shellPackages = options.shellPackages;
    this.#ids = new ProjectIds(options.registry);
    this.#records = options.storage === undefined ?
      undefined :
      new ProjectRecords({
        storage: options.storage,
        registry: options.registry,
        ids: this.#ids,
        logger
      });
    this.#forget = async(projectId) => {
      await this.#records?.remove(projectId);
      await options.forget(projectId);
    };
    this.#opened = new OpenProjects({
      idleMs: options.idleMs,
      open: (slug) => this.#launch(slug),
      logger
    });
    this.#archives = options.registry.archives === null ?
      null :
      new HostedArchives({
        projects: options.registry.archives,
        ids: this.#ids,
        export: async(root) => exportClosedProject(
          await this.#openFitting(root),
          options.storage === undefined ?
            undefined :
            new MemoryAssetSource()
        ),
        restored: (slug) => this.#refreshRecord(slug),
        forget: this.#forget,
        logger
      });
  }

  get removal(): ProjectRemoval {
    return this.#archives === null ? "unlist" : "archive";
  }

  get archives(): HostedArchives {
    if (this.#archives === null) {
      throw new ProjectFolderError("this server keeps no archived projects");
    }

    return this.#archives;
  }

  async recover(): Promise<void> {
    await this.#records?.recover();
  }

  startPurge(): void {
    this.#archives?.startPurge();
  }

  acquire(
    slug: string
  ): Promise<ProjectLease<TBackend>> {
    return this.#opened.acquire(slug);
  }

  async statuses(): Promise<ProjectStatus[]> {
    const checked = await Promise.all(
      (await this.#registry.list()).map((entry) => this.#check(entry))
    );
    const statuses: ProjectStatus[] = [];
    for (const status of checked) {
      statuses.push(await this.#claim(status));
    }

    return statuses;
  }

  async create(
    slug: string
  ): Promise<void> {
    await this.#registry.create(slug, (root) => this.#openProject(root));
  }

  async import(
    slug: string,
    account: Account,
    archive: AssetArchive
  ): Promise<void> {
    this.#unseeded.add(slug);
    try {
      await this.create(slug);
      await this.#restore(slug, account, archive);
    }
    finally {
      this.#unseeded.delete(slug);
    }
  }

  async rename(
    slug: string,
    to: string
  ): Promise<void> {
    await this.#retire(slug, async() => {
      await this.#registry.rename(slug, to);
      await this.#refreshRecord(to);
    });
  }

  async archive(
    slug: string
  ): Promise<void> {
    const { archives } = this;
    await this.#withdraw(slug, (entry) => archives.archive(entry));
  }

  async remove(
    slug: string
  ): Promise<void> {
    await this.#withdraw(slug, () => this.#registry.remove(slug));
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#opened[Symbol.asyncDispose]();
    await this.#archives?.[Symbol.asyncDispose]();
    await this.#records?.[Symbol.asyncDispose]();
  }

  async #retire(
    slug: string,
    action: () => Promise<unknown>
  ): Promise<void> {
    this.#fitted.delete(slug);
    await this.#opened.retire(slug, action);
  }

  async #withdraw(
    slug: string,
    action: (entry: ProjectEntry) => Promise<void>
  ): Promise<void> {
    await this.#retire(slug, async() => {
      const entry = await this.#entry(slug);
      const file = await ProjectFile.read(entry.root).catch(() => null);
      await action(entry);
      if (file !== null) {
        await this.#records?.refresh({ slug, file });
      }
    });
  }

  async #refreshRecord(
    slug: string
  ): Promise<void> {
    const { root } = await this.#entry(slug);
    const file = await ProjectFile.read(root).catch(() => null);
    if (file !== null) {
      await this.#records?.refresh({ slug, file });
    }
  }

  async #entry(
    slug: string
  ): Promise<ProjectEntry> {
    const root = await this.#registry.resolve(slug);
    if (root === null) {
      throw new UnknownProjectError(slug);
    }

    return {
      slug,
      root
    };
  }

  async #launch(
    slug: string
  ): Promise<TBackend> {
    const { root } = await this.#entry(slug);
    try {
      const project = await this.#openFitting(root);
      await this.#ids.claim(project.id, slug);

      const backend = await this.#start(project, {
        seed: this.#unseeded.has(slug) ? undefined : this.#seed,
        restart: () => this.#opened.close(slug)
      });
      const refresh = (): void => {
        void this.#records?.refresh({ slug, file: project.file });
      };
      project.file.on("changed", refresh);
      refresh();

      return backend;
    }
    catch (error) {
      this.#logger
        .withMetadata({ project: slug })
        .withError(error)
        .error("project not opened");

      throw new ProjectUnavailableError(slug, error);
    }
  }

  async #openFitting(
    root: string
  ): Promise<Project> {
    const project = await this.#openProject(root);
    this.#shellPackages?.require(project);

    return project;
  }

  async #requireFitting(
    slug: string,
    file: ProjectFile
  ): Promise<void> {
    if (this.#fitted.get(slug) === file.revision) {
      return;
    }

    this.#fitted.delete(slug);
    await this.#openFitting(file.root);
    this.#fitted.set(slug, file.revision);
  }

  async #restore(
    slug: string,
    account: Account,
    archive: AssetArchive
  ): Promise<void> {
    try {
      using lease = await this.#opened.acquire(slug);
      await lease.project.archive.restore(account, archive);
    }
    catch (error) {
      await this.#retire(slug, () => this.#discard(slug));

      throw error;
    }
  }

  async #discard(
    slug: string
  ): Promise<void> {
    const { root } = await this.#entry(slug);
    const id = await ProjectFile.read(root)
      .then((file) => Project.findId(file))
      .catch(() => null);
    await this.#registry.discard(slug);
    if (id === null) {
      return;
    }
    try {
      await this.#forget(id);
    }
    catch (error) {
      this.#logger
        .withMetadata({
          project: slug,
          projectId: id
        })
        .withError(error)
        .error("failed import left data behind");
    }
  }

  async #check(
    entry: ProjectEntry
  ): Promise<ProjectStatus> {
    let id: string | null = null;
    let access: ProjectAccessSummary | null = null;
    try {
      const file = await ProjectFile.read(entry.root);
      id = Project.findId(file);
      access = accessSummary(ProjectAccess.read(file.data, file.path));
      if (id !== null) {
        await this.#requireFitting(entry.slug, file);
      }

      return {
        ...entry,
        id,
        access,
        unavailable: null
      };
    }
    catch (error) {
      return {
        ...entry,
        id,
        access,
        unavailable: reason(error)
      };
    }
  }

  async #claim(
    status: ProjectStatus
  ): Promise<ProjectStatus> {
    if (status.id === null || status.unavailable !== null) {
      return status;
    }
    try {
      await this.#ids.claim(status.id, status.slug);

      return status;
    }
    catch (error) {
      return {
        ...status,
        unavailable: reason(error)
      };
    }
  }
}

function reason(
  error: unknown
): string {
  return error instanceof Error ? error.message : String(error);
}

function accessSummary(
  access: ProjectAccess
): ProjectAccessSummary {
  return {
    join: access.join,
    listed: access.listed,
    guests: access.guests,
    description: access.description
  };
}
