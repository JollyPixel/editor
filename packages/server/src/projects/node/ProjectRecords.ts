// Import Third-party Dependencies
import { ProjectFile } from "@jolly-pixel/asset-server/node";
import { TaskChain } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { Project } from "../../project/node/Project.ts";
import type {
  ProjectRecord,
  ProjectStorage
} from "../../storage/node/ProjectStorage.ts";
import { heldProjects } from "./projectEntries.ts";
import type {
  ProjectHolder,
  ProjectIds
} from "./ProjectIds.ts";
import type { ProjectRegistry } from "./ProjectRegistry.ts";

export interface ProjectRecordsOptions {
  storage: ProjectStorage;
  registry: ProjectRegistry;
  ids: ProjectIds;
}

export class ProjectRecords implements AsyncDisposable {
  #storage: ProjectStorage;
  #registry: ProjectRegistry;
  #ids: ProjectIds;
  #chains = new Map<string, TaskChain>();

  constructor(
    options: ProjectRecordsOptions
  ) {
    this.#storage = options.storage;
    this.#registry = options.registry;
    this.#ids = options.ids;
  }

  async refresh(
    last: ProjectHolder
  ): Promise<void> {
    const id = Project.findId(last.file);
    if (id === null) {
      return;
    }

    await this.#run(id, async() => {
      try {
        const holder = await this.#ids.holder(id);
        const { slug, file } = holder ?? last;
        await this.#storage.saveRecord({
          version: 1,
          id,
          slug,
          archived: holder === null,
          file: file.data
        });
      }
      catch (error) {
        console.error("The record of the project \"%s\" was not saved", last.slug, error);
      }
    });
  }

  remove(
    projectId: string
  ): Promise<void> {
    return this.#run(projectId, () => this.#storage.remove(projectId));
  }

  async recover(): Promise<void> {
    const held = await this.#held();
    let records: ProjectRecord[];
    try {
      records = await this.#storage.records();
    }
    catch (error) {
      if (held.size === 0) {
        throw error;
      }
      console.error("The storage was not searched for lost projects", error);

      return;
    }

    for (const { id, slug, archived, file } of records) {
      if (archived || held.has(id) || held.has(slug)) {
        continue;
      }
      try {
        const root = await this.#registry.recover(
          { id, slug },
          (folder) => ProjectFile.readOrCreate(folder, file)
        );
        if (root !== null) {
          console.info("Recovered the project \"%s\" from its storage", slug);
        }
      }
      catch (error) {
        console.error("The project \"%s\" was not recovered", slug, error);
      }
    }
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await Promise.all(
      Array.from(this.#chains.values(), (chain) => chain.settled())
    );
  }

  async #held(): Promise<Set<string>> {
    const entries = await heldProjects(await this.#registry.list());
    const hosted = await Promise.all(entries.map(async({ slug, root }) => {
      const id = await ProjectFile.read(root).then(Project.findId, () => null);

      return id ?? slug;
    }));
    const archives = await this.#registry.archives?.records() ?? [];

    return new Set([
      ...hosted,
      ...archives.map(({ projectId, slug }) => projectId ?? slug)
    ]);
  }

  async #run(
    projectId: string,
    task: () => Promise<void>
  ): Promise<void> {
    const chain = this.#chains.get(projectId) ?? new TaskChain();
    this.#chains.set(projectId, chain);
    try {
      await chain.run(task);
    }
    finally {
      if (chain.idle) {
        this.#chains.delete(projectId);
      }
    }
  }
}
