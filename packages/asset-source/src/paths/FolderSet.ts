export class FolderSet implements Iterable<string> {
  #paths = new Set<string>();

  constructor(
    folders: Iterable<string> = []
  ) {
    for (const folder of folders) {
      this.add(folder);
    }
  }

  get size(): number {
    return this.#paths.size;
  }

  has(
    folder: string
  ): boolean {
    return this.#paths.has(folder);
  }

  add(
    folder: string
  ): this {
    this.addParents(folder);
    this.#paths.add(folder);

    return this;
  }

  addParents(
    assetPath: string
  ): this {
    for (
      let end = assetPath.lastIndexOf("/");
      end > 0 && !this.#paths.has(assetPath.slice(0, end));
      end = assetPath.lastIndexOf("/", end - 1)
    ) {
      this.#paths.add(assetPath.slice(0, end));
    }

    return this;
  }

  subtree(
    root: string
  ): string[] {
    const folders: string[] = [];
    for (const folder of this.#paths) {
      if (isWithinFolder(folder, root)) {
        folders.push(folder);
      }
    }

    return folders.sort();
  }

  prune(
    root: string,
    files: Iterable<string>
  ): string[] {
    const held = new FolderSet();
    for (const file of files) {
      held.addParents(file);
    }

    const pruned = this.subtree(root).filter((folder) => !held.has(folder));
    for (const folder of pruned) {
      this.#paths.delete(folder);
    }

    return pruned;
  }

  equals(
    other: FolderSet
  ): boolean {
    return this.size === other.size &&
      [...this].every((folder) => other.has(folder));
  }

  toJSON(): string[] {
    return [...this.#paths].sort();
  }

  [Symbol.iterator](): IterableIterator<string> {
    return this.#paths.values();
  }
}

export function isWithinFolder(
  path: string,
  folder: string
): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}
