// Import Node.js Dependencies
import fs from "node:fs/promises";
import type { Dirent } from "node:fs";
import path from "node:path";

// Import Third-party Dependencies
import { ContainedRoot } from "@openally/servo";
import picomatch from "picomatch";

// Import Internal Dependencies
import type { AssetEntryType } from "../../AssetSource.ts";
import { AssetPathEscapeError } from "../../errors/AssetPathEscapeError.ts";
import { normalizeAssetPath } from "../../paths/index.ts";
import { DEFAULT_IGNORED_PATHS } from "./ignoredPaths.ts";

// CONSTANTS
const kKeptFolderCodes = new Set([
  "ENOTEMPTY",
  "EEXIST"
]);

export interface FilesystemTreeOptions {
  ignore?: readonly string[];
  isTemporary: (name: string) => boolean;
}

export class FilesystemTree {
  #contained: ContainedRoot;
  #isIgnored: (assetPath: string) => boolean;
  #isTemporary: (name: string) => boolean;

  constructor(
    root: string,
    options: FilesystemTreeOptions
  ) {
    const {
      ignore = [],
      isTemporary
    } = options;

    this.#contained = new ContainedRoot(root);
    this.#isIgnored = picomatch(
      [
        ...DEFAULT_IGNORED_PATHS,
        ...ignore
      ],
      {
        dot: true,
        nocase: true
      }
    );
    this.#isTemporary = isTemporary;
  }

  get root(): string {
    return this.#contained.root;
  }

  isIgnored(
    assetPath: string
  ): boolean {
    return this.#isIgnored(assetPath);
  }

  async contain(
    assetPath: string
  ): Promise<string> {
    const relative = normalizeAssetPath(assetPath);
    const absolute = path.join(this.root, relative);
    const real = await this.#contained.resolve(relative);
    if (real === null) {
      throw new AssetPathEscapeError(assetPath);
    }
    if (real === absolute) {
      return absolute;
    }

    const realRoot = await this.#contained.resolve(".");
    if (realRoot === null) {
      throw new AssetPathEscapeError(assetPath);
    }
    if (
      this.#isIgnored(toPosix(path.relative(realRoot, real))) &&
      !this.#isIgnored(relative)
    ) {
      throw new AssetPathEscapeError(assetPath, "reserved");
    }

    return absolute;
  }

  excludes(
    absolute: string
  ): boolean {
    const relative = this.#relative(absolute);

    return relative !== null && this.#isIgnored(relative);
  }

  assetPath(
    absolute: string,
    type: AssetEntryType
  ): string | null {
    const relative = this.#relative(absolute);
    if (
      relative === null ||
      this.#hides(relative, path.basename(absolute), type)
    ) {
      return null;
    }

    return relative;
  }

  async prune(
    absolute: string
  ): Promise<boolean> {
    try {
      const dirents = await fs.readdir(absolute, { withFileTypes: true });
      const folders = dirents.filter((dirent) => dirent.isDirectory());
      const pruned = await Promise.all(
        folders.map((dirent) => this.prune(path.join(absolute, dirent.name)))
      );
      if (folders.length < dirents.length || pruned.includes(false)) {
        return false;
      }
      await fs.rmdir(absolute);

      return true;
    }
    catch (error: any) {
      if (error.code === "ENOENT") {
        return true;
      }
      if (kKeptFolderCodes.has(error.code)) {
        return false;
      }

      throw error;
    }
  }

  files(): AsyncIterableIterator<string> {
    return this.#walk("file");
  }

  folders(): AsyncIterableIterator<string> {
    return this.#walk("folder");
  }

  async* #walk(
    type: AssetEntryType
  ): AsyncIterableIterator<string> {
    const pending = [""];
    for (let folder = pending.pop(); folder !== undefined; folder = pending.pop()) {
      const prefix = folder === "" ? "" : `${folder}/`;

      for (const dirent of await this.#read(folder)) {
        const assetPath = prefix + dirent.name;
        if (dirent.isDirectory()) {
          if (this.#isIgnored(assetPath)) {
            continue;
          }

          pending.push(assetPath);
          if (type === "folder") {
            yield assetPath;
          }
        }
        else if (
          type === "file" &&
          dirent.isFile() &&
          !this.#hides(assetPath, dirent.name, "file")
        ) {
          yield assetPath;
        }
      }
    }
  }

  #hides(
    assetPath: string,
    name: string,
    type: AssetEntryType
  ): boolean {
    return this.#isIgnored(assetPath) ||
      (type === "file" && this.#isTemporary(name));
  }

  async #read(
    folder: string
  ): Promise<Dirent[]> {
    try {
      return await fs.readdir(
        path.join(this.root, folder),
        { withFileTypes: true }
      );
    }
    catch (error: any) {
      if (folder === "" && error.code === "ENOENT") {
        return [];
      }

      throw error;
    }
  }

  #relative(
    absolute: string
  ): string | null {
    const relative = path.relative(this.root, absolute);
    if (
      relative.length === 0 ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      return null;
    }

    return toPosix(relative);
  }
}

function toPosix(
  relative: string
): string {
  return relative.replaceAll("\\", "/");
}
