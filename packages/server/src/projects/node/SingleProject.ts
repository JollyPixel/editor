// Import Node.js Dependencies
import path from "node:path";

// Import Internal Dependencies
import { ProjectFolderError } from "./errors/ProjectFolderError.ts";
import { holdsProject } from "./projectEntries.ts";
import type {
  FolderFiller,
  ProjectEntry,
  ProjectRegistry,
  RecoveredProject
} from "./ProjectRegistry.ts";

export class SingleProject implements ProjectRegistry {
  readonly archives = null;
  readonly slug: string;

  #root: string;

  constructor(
    root: string
  ) {
    this.#root = path.resolve(root);
    this.slug = path.basename(this.#root);
  }

  resolve(
    slug: string
  ): Promise<string | null> {
    return Promise.resolve(slug === this.slug ? this.#root : null);
  }

  list(): Promise<ProjectEntry[]> {
    return Promise.resolve([
      {
        slug: this.slug,
        root: this.#root
      }
    ]);
  }

  create(): Promise<string> {
    return refuseFolderChange();
  }

  rename(): Promise<string> {
    return refuseFolderChange();
  }

  remove(): Promise<void> {
    return refuseFolderChange();
  }

  discard(): Promise<void> {
    return refuseFolderChange();
  }

  async recover(
    { slug }: RecoveredProject,
    fill: FolderFiller
  ): Promise<string | null> {
    if (slug !== this.slug || await holdsProject(this.#root)) {
      return null;
    }
    await fill(this.#root);

    return this.#root;
  }
}

function refuseFolderChange(): Promise<never> {
  return Promise.reject(
    new ProjectFolderError("this server keeps no projects folder")
  );
}
