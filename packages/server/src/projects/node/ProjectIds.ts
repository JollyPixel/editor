// Import Third-party Dependencies
import { ProjectFile } from "@jolly-pixel/asset-server/node";

// Import Internal Dependencies
import { Project } from "../../project/node/Project.ts";
import { DuplicateProjectError } from "./errors/DuplicateProjectError.ts";
import type { ProjectRegistry } from "./ProjectRegistry.ts";

export interface ProjectHolder {
  slug: string;
  file: ProjectFile;
}

export class ProjectIds {
  #registry: ProjectRegistry;
  #owners = new Map<string, string>();

  constructor(
    registry: ProjectRegistry
  ) {
    this.#registry = registry;
  }

  async claim(
    id: string,
    slug: string
  ): Promise<void> {
    const owner = this.#owners.get(id);
    if (owner !== undefined && owner !== slug && await this.#held(owner, id) !== null) {
      throw new DuplicateProjectError(slug, owner);
    }
    this.#owners.set(id, slug);
  }

  async hosted(
    id: string
  ): Promise<boolean> {
    return await this.holder(id) !== null;
  }

  async holder(
    id: string
  ): Promise<ProjectHolder | null> {
    const owner = this.#owners.get(id);
    const claimed = owner === undefined ?
      null :
      await this.#held(owner, id);
    if (claimed !== null) {
      return claimed;
    }
    for (const { slug } of await this.#registry.list()) {
      const holder = await this.#held(slug, id);
      if (holder !== null) {
        return holder;
      }
    }

    return null;
  }

  async #held(
    slug: string,
    id: string
  ): Promise<ProjectHolder | null> {
    const root = await this.#registry.resolve(slug);
    if (root === null) {
      return null;
    }
    const file = await ProjectFile.read(root);

    return Project.findId(file) === id ? { slug, file } : null;
  }
}
