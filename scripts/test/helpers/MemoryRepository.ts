// Import Internal Dependencies
import type { Repository } from "../../workspace/Repository.ts";
import type { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";

export interface MemoryRepositoryOptions {
  files?: Record<string, string>;
  tracked?: readonly string[];
  workspaces?: readonly WorkspaceProject[];
}

export class MemoryRepository implements Repository {
  readonly files: readonly string[];
  readonly tracked: readonly string[];
  readonly workspaces: readonly WorkspaceProject[];
  readonly #contents: ReadonlyMap<string, string>;

  constructor(
    options: MemoryRepositoryOptions
  ) {
    this.#contents = new Map(Object.entries(options.files ?? {}));
    this.files = [...this.#contents.keys()];
    this.tracked = options.tracked ?? this.files;
    this.workspaces = options.workspaces ?? [];
  }

  read(
    file: string
  ): string | null {
    return this.#contents.get(file) ?? null;
  }

  entries(
    directory: string
  ): ReadonlySet<string> | null {
    const prefix = directory === "" ? "" : `${directory}/`;
    const names = this.files
      .filter((file) => file.startsWith(prefix))
      .map((file) => file.slice(prefix.length).split("/")[0]);

    return names.length === 0 ? null : new Set(names);
  }
}
