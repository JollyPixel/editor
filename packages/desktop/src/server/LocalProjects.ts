// Import Third-party Dependencies
import type {
  FolderFiller,
  ProjectHost,
  ProjectList
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import type {
  ListedProject,
  ProjectCall,
  ProjectCallResult
} from "./protocol.ts";

export interface LocalProjectsOptions {
  list: ProjectList;
  host: ProjectHost;
  openProject: FolderFiller;
}

export class LocalProjects {
  #list: ProjectList;
  #host: ProjectHost;
  #openProject: FolderFiller;

  constructor(
    options: LocalProjectsOptions
  ) {
    this.#list = options.list;
    this.#host = options.host;
    this.#openProject = options.openProject;
  }

  answer(
    call: ProjectCall
  ): Promise<ProjectCallResult<ProjectCall>> {
    switch (call.name) {
      case "list":
        return this.#listed();
      case "add":
        return this.#add(call.root);
      case "create":
        return this.#create(call.root);
      case "forget":
        return this.#host.remove(call.slug);
      default:
        return call satisfies never;
    }
  }

  async #add(
    root: string
  ): Promise<void> {
    await this.#list.add(root);
  }

  async #create(
    root: string
  ): Promise<string> {
    const created = await this.#list.createAt(root, this.#openProject);

    return created.slug;
  }

  async #listed(): Promise<ListedProject[]> {
    const statuses = await this.#host.statuses();

    return statuses.map((status) => {
      return {
        slug: status.slug,
        root: status.root,
        unavailable: status.unavailable
      };
    });
  }
}
