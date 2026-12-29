// Import Internal Dependencies
import type { ObjectStore } from "#src/index.ts";

export class MemoryObjectStore implements ObjectStore {
  readonly objects = new Map<string, Uint8Array>();

  async get(
    key: string
  ): Promise<Uint8Array | null> {
    const data = this.objects.get(key);

    return data === undefined ? null : new Uint8Array(data);
  }

  async has(
    key: string
  ): Promise<boolean> {
    return this.objects.has(key);
  }

  async put(
    key: string,
    data: Uint8Array
  ): Promise<void> {
    this.objects.set(key, new Uint8Array(data));
  }

  async putIfAbsent(
    key: string,
    data: Uint8Array
  ): Promise<boolean> {
    if (this.objects.has(key)) {
      return false;
    }
    this.objects.set(key, new Uint8Array(data));

    return true;
  }

  async delete(
    key: string
  ): Promise<void> {
    this.objects.delete(key);
  }

  async* list(
    prefix: string
  ): AsyncIterableIterator<string> {
    for (const key of [...this.objects.keys()]) {
      if (key.startsWith(prefix)) {
        yield key;
      }
    }
  }
}
