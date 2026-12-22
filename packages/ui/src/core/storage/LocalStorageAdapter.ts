// Import Internal Dependencies
import type { StorageAdapter } from "./StorageAdapter.ts";
import { MemoryStorageAdapter } from "./MemoryStorageAdapter.ts";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(
    key: string,
    value: string
  ): void;
}

export interface LocalStorageAdapterOptions {
  resolve?: () => StorageLike | undefined;
}

export class LocalStorageAdapter implements StorageAdapter {
  #fallback = new MemoryStorageAdapter();
  #storage: StorageLike | null = null;

  constructor(
    options: LocalStorageAdapterOptions = {}
  ) {
    const { resolve = () => globalThis.localStorage } = options;

    try {
      const storage = resolve();
      this.#storage = typeof storage?.getItem === "function" ? storage : null;
    }
    catch {
      this.#storage = null;
    }
  }

  get persistent() {
    return this.#storage !== null;
  }

  get(
    key: string
  ): string | null {
    if (this.#storage !== null) {
      try {
        return this.#storage.getItem(key);
      }
      catch {
        this.#storage = null;
      }
    }

    return this.#fallback.get(key);
  }

  set(
    key: string,
    value: string
  ): void {
    this.#fallback.set(key, value);
    if (this.#storage === null) {
      return;
    }

    try {
      this.#storage.setItem(key, value);
    }
    catch {
      this.#storage = null;
    }
  }
}
