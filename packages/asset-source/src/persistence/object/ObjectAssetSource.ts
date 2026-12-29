// Import Internal Dependencies
import type { AssetSource } from "../../AssetSource.ts";
import { AssetPathNotFoundError } from "../../errors/AssetPathNotFoundError.ts";
import {
  FolderSet,
  isStatePath,
  normalizeAssetPath
} from "../../paths/index.ts";
import type { ObjectStore } from "./ObjectStore.ts";

export interface ObjectAssetSourceOptions {
  /**
   * Start of every key, followed by a `/` when it does not end with one.
   * @default ""
   */
  prefix?: string;
}

export class ObjectAssetSource implements AssetSource {
  #store: ObjectStore;
  #prefix: string;

  constructor(
    store: ObjectStore,
    options: ObjectAssetSourceOptions = {}
  ) {
    const { prefix = "" } = options;
    this.#store = store;
    this.#prefix = prefix === "" || prefix.endsWith("/") ?
      prefix :
      `${prefix}/`;
  }

  async read(
    path: string
  ): Promise<Uint8Array> {
    const file = normalizeAssetPath(path);
    const data = await this.#store.get(this.#key(file));
    if (data === null) {
      throw new AssetPathNotFoundError(file);
    }

    return data;
  }

  async exists(
    path: string
  ): Promise<boolean> {
    return this.#store.has(
      this.#key(normalizeAssetPath(path))
    );
  }

  async write(
    path: string,
    data: Uint8Array
  ): Promise<void> {
    await this.#store.put(
      this.#key(normalizeAssetPath(path)),
      data
    );
  }

  async writeIfAbsent(
    path: string,
    data: Uint8Array
  ): Promise<boolean> {
    return this.#store.putIfAbsent(
      this.#key(normalizeAssetPath(path)),
      data
    );
  }

  async delete(
    path: string
  ): Promise<void> {
    const file = normalizeAssetPath(path);
    const key = this.#key(file);
    if (!await this.#store.has(key)) {
      return;
    }

    await this.#markParent(file);
    await this.#store.delete(key);
  }

  isIgnored(
    path: string
  ): boolean {
    return isStatePath(path);
  }

  async list(): Promise<string[]> {
    const files: string[] = [];
    for await (const entry of this.#entries()) {
      if (!entry.endsWith("/") && !this.isIgnored(entry)) {
        files.push(entry);
      }
    }

    return files.sort();
  }

  async folders(): Promise<string[]> {
    const folders = new FolderSet();
    for await (const entry of this.#entries()) {
      folders.addParents(entry);
    }

    return folders
      .toJSON()
      .filter((path) => !this.isIgnored(path));
  }

  async createFolder(
    path: string
  ): Promise<void> {
    await this.#mark(
      normalizeAssetPath(path)
    );
  }

  async deleteFolder(
    path: string
  ): Promise<void> {
    const folder = normalizeAssetPath(path);
    const markers: string[] = [];
    let holdsFile = false;
    for await (const entry of this.#entries(`${folder}/`)) {
      if (entry.endsWith("/")) {
        markers.push(entry);
      }
      else {
        holdsFile = true;
      }
    }

    if (markers.length > 0 && !holdsFile) {
      await this.#markParent(folder);
    }
    for (const marker of markers) {
      await this.#store.delete(this.#key(marker));
    }
  }

  #key(
    path: string
  ): string {
    return `${this.#prefix}${path}`;
  }

  async #mark(
    folder: string
  ): Promise<void> {
    await this.#store.put(
      this.#key(`${folder}/`),
      new Uint8Array()
    );
  }

  async #markParent(
    path: string
  ): Promise<void> {
    const end = path.lastIndexOf("/");
    if (end !== -1) {
      await this.#mark(path.slice(0, end));
    }
  }

  async* #entries(
    folder = ""
  ): AsyncIterableIterator<string> {
    for await (const key of this.#store.list(this.#key(folder))) {
      if (key !== this.#prefix) {
        yield key.slice(this.#prefix.length);
      }
    }
  }
}
