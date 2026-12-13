// Import Internal Dependencies
import type { ThumbnailStore } from "./BlockThumbnails.ts";

// CONSTANTS
const kDatabase = "jolly-pixel.voxel-map.thumbnails";
const kStore = "thumbnails";
const kUsedIndex = "usedAt";
const kMaxEntries = 512;

interface StoredThumbnail {
  image: Blob;
  usedAt: number;
}

export class IndexedThumbnails implements ThumbnailStore {
  static open(): IndexedThumbnails {
    return new IndexedThumbnails(
      globalThis.indexedDB === undefined ?
        Promise.resolve(null) :
        openDatabase().catch(() => null)
    );
  }

  readonly #database: Promise<IDBDatabase | null>;
  #pruned = false;

  constructor(
    database: Promise<IDBDatabase | null>
  ) {
    this.#database = database;
  }

  async read(
    keys: readonly string[]
  ): Promise<Map<string, Blob>> {
    const images = new Map<string, Blob>();
    const database = await this.#database;
    if (database === null) {
      return images;
    }

    const transaction = database.transaction(kStore, "readonly");
    const store = transaction.objectStore(kStore);
    for (const key of keys) {
      const request = store.get(key);
      request.onsuccess = () => {
        const stored: unknown = request.result;
        if (
          typeof stored === "object" &&
          stored !== null &&
          "image" in stored &&
          stored.image instanceof Blob
        ) {
          images.set(key, stored.image);
        }
      };
    }
    await settle(transaction);
    touch(database, images).catch(() => void 0);

    return images;
  }

  async write(
    key: string,
    image: Blob
  ): Promise<void> {
    const database = await this.#database;
    if (database === null) {
      return;
    }

    const transaction = database.transaction(kStore, "readwrite");
    const stored: StoredThumbnail = {
      image,
      usedAt: Date.now()
    };
    transaction.objectStore(kStore).put(stored, key);
    await settle(transaction);
    if (!this.#pruned) {
      this.#pruned = true;
      await prune(database);
    }
  }
}

async function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(kDatabase, 1);
  request.onupgradeneeded = () => {
    request.result
      .createObjectStore(kStore)
      .createIndex(kUsedIndex, kUsedIndex);
  };

  return new Promise<IDBDatabase>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function touch(
  database: IDBDatabase,
  images: Map<string, Blob>
): Promise<void> {
  if (images.size === 0) {
    return Promise.resolve();
  }

  const transaction = database.transaction(kStore, "readwrite");
  const store = transaction.objectStore(kStore);
  const usedAt = Date.now();
  for (const [key, image] of images) {
    const stored: StoredThumbnail = {
      image,
      usedAt
    };
    store.put(stored, key);
  }

  return settle(transaction);
}

function prune(
  database: IDBDatabase
): Promise<void> {
  const transaction = database.transaction(kStore, "readwrite");
  const store = transaction.objectStore(kStore);
  const count = store.count();
  count.onsuccess = () => {
    let excess = count.result - kMaxEntries;
    if (excess <= 0) {
      return;
    }

    const cursor = store.index(kUsedIndex).openKeyCursor();
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (current === null || excess <= 0) {
        return;
      }
      store.delete(current.primaryKey);
      excess--;
      current.continue();
    };
  };

  return settle(transaction);
}

function settle(
  transaction: IDBTransaction
): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
