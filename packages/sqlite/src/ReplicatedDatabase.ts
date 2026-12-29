// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

// Import Third-party Dependencies
import { TaskChain } from "@jolly-pixel/utils";
import type {
  Replica,
  ReplicaClient
} from "@platformatic/sqlite-js-stream";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  databaseFiles,
  replicationFolder
} from "./databaseFiles.ts";
import {
  COMPACTED_LEVEL,
  ReplicaMaintenance
} from "./ReplicaMaintenance.ts";
import { SqliteDatabase } from "./SqliteDatabase.ts";

// CONSTANTS
const kSyncIntervalMs = 1_000;
const kMaxRetryMs = 60_000;
const kCloseTimeoutMs = 10_000;
const kCheckpointBytes = 8 * 1024 * 1024;
const kOwnerOnlyDirectoryMode = 0o700;
const kChangesSchema = z.object({
  changes: z.number()
});

export type { ReplicaClient } from "@platformatic/sqlite-js-stream";

type ReplicationLibrary = typeof import("@platformatic/sqlite-js-stream");

export interface ReplicatedDatabaseOptions {
  client: ReplicaClient;
  /**
   * Told the first failure of each outage, and of the cleanup of the replica.
   * Both are tried again.
   */
  onError?: (error: unknown) => void;
  /**
   * @default 1000
   */
  syncIntervalMs?: number;
  /**
   * Longest wait for the last sync when the database closes.
   * @default 10000
   */
  closeTimeoutMs?: number;
}

interface ReplicatedDatabaseParts {
  location: string;
  library: ReplicationLibrary;
  replica: Replica;
  database: SqliteDatabase;
  walKeeper: DatabaseSync;
  setAside: string | null;
  isReplicaEmptied: boolean;
}

export class ReplicatedDatabase implements AsyncDisposable {
  static async open(
    location: string,
    options: ReplicatedDatabaseOptions
  ): Promise<ReplicatedDatabase> {
    const library = await import("@platformatic/sqlite-js-stream");
    const { DatabaseSync } = await import("node:sqlite");
    await fs.mkdir(
      replicationFolder(location),
      {
        recursive: true,
        mode: kOwnerOnlyDirectoryMode
      }
    );

    using opening = new DisposableStack();
    const replica = opening.adopt(
      new library.Replica(location, options.client, undefined, {
        maxLevel: COMPACTED_LEVEL
      }),
      (opened) => opened.close()
    );
    const isMissing = await fs.stat(location).then(
      ({ size }) => size === 0,
      () => true
    );
    const localPosition = await replica.localPos();
    const replicaPosition = await replica.calcPos();
    let setAside: string | null = null;
    if (replicaPosition > 0n && (isMissing || replicaPosition > localPosition)) {
      if (!isMissing) {
        setAside = await ReplicatedDatabase.#setAside(location);
      }
      await replica.restore({ outputPath: location });
    }

    const database = opening.use(await SqliteDatabase.open(location, (db) => {
      db.exec("PRAGMA wal_autocheckpoint = 0");

      return db;
    }));
    const walKeeper = opening.adopt(
      new DatabaseSync(location, { readOnly: true }),
      (opened) => opened.close()
    );
    walKeeper.prepare("SELECT count(*) FROM sqlite_schema").get();
    opening.move();

    return new ReplicatedDatabase(
      {
        location,
        library,
        replica,
        database,
        walKeeper,
        setAside,
        isReplicaEmptied: replicaPosition === 0n && localPosition > 0n
      },
      options
    );
  }

  static async #setAside(
    location: string
  ): Promise<string> {
    const folder = path.join(
      replicationFolder(location),
      `replaced-${Date.now()}`
    );
    await fs.mkdir(folder);
    const present = new Set(await fs.readdir(path.dirname(location)));
    for (const file of databaseFiles(path.basename(location))) {
      if (present.has(file)) {
        await fs.rename(
          path.join(path.dirname(location), file),
          path.join(folder, file)
        );
      }
    }

    return folder;
  }

  readonly database: SqliteDatabase;
  readonly setAside: string | null;

  #location: string;
  #library: ReplicationLibrary;
  #replica: Replica;
  #walKeeper: DatabaseSync;
  #isReplicaEmptied: boolean;
  #maintenance: ReplicaMaintenance;
  #onError: (error: unknown) => void;
  #syncIntervalMs: number;
  #closeTimeoutMs: number;
  #failures = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #tasks = new TaskChain();
  #closing: Promise<void> | undefined;

  private constructor(
    parts: ReplicatedDatabaseParts,
    options: ReplicatedDatabaseOptions
  ) {
    this.database = parts.database;
    this.setAside = parts.setAside;
    this.#location = parts.location;
    this.#library = parts.library;
    this.#replica = parts.replica;
    this.#walKeeper = parts.walKeeper;
    this.#isReplicaEmptied = parts.isReplicaEmptied;
    this.#onError = options.onError ?? (() => undefined);
    this.#maintenance = new ReplicaMaintenance(parts.replica, this.#onError);
    this.#syncIntervalMs = options.syncIntervalMs ?? kSyncIntervalMs;
    this.#closeTimeoutMs = options.closeTimeoutMs ?? kCloseTimeoutMs;
    this.#schedule();
  }

  sync(): Promise<void> {
    return this.#tasks.run(async() => {
      await this.#upload();
      await this.#checkpoint();
      await this.#maintenance.run();
    });
  }

  [Symbol.asyncDispose](): Promise<void> {
    this.#closing ??= this.#close();

    return this.#closing;
  }

  async #close(): Promise<void> {
    clearTimeout(this.#timer);
    this.database.close();
    try {
      await Promise.race([
        this.#tasks.run(() => this.#upload()),
        sleep(this.#closeTimeoutMs, undefined, { ref: false }).then(() => {
          throw new Error(
            `"${this.#location}" closed before its last changes were replicated`
          );
        })
      ]);
    }
    catch (error) {
      this.#onError(error);
    }
    finally {
      this.#replica.close();
      this.#walKeeper.close();
    }
  }

  #schedule(): void {
    if (this.#closing !== undefined) {
      return;
    }

    this.#timer = setTimeout(
      () => void this.#tick(),
      Math.min(
        this.#syncIntervalMs * 2 ** this.#failures,
        Math.max(this.#syncIntervalMs, kMaxRetryMs)
      )
    );
    this.#timer.unref();
  }

  async #tick(): Promise<void> {
    try {
      await this.sync();
      this.#failures = 0;
    }
    catch (error) {
      this.#failures++;
      if (this.#failures === 1) {
        this.#onError(error);
      }
    }
    this.#schedule();
  }

  async #upload(): Promise<void> {
    if (this.#isReplicaEmptied) {
      await this.#replica.snapshot();
      this.#isReplicaEmptied = false;
    }
    if (await this.#replica.sync() !== null) {
      this.#maintenance.request();
    }
  }

  async #checkpoint(): Promise<void> {
    const { size } = await fs.stat(`${this.#location}-wal`);
    if (size < kCheckpointBytes || !this.database.isOpen) {
      return;
    }

    const changes = this.#changes();
    const token = await this.#replica.prepareCheckpoint();
    if (this.database.isOpen && this.#changes() === changes) {
      this.#library.runCheckpoint({
        prepare: (sql) => {
          return {
            get: () => this.database.get(z.unknown(), sql)
          };
        }
      }, token);
    }
  }

  #changes(): number | undefined {
    return this.database.get(
      kChangesSchema,
      "SELECT total_changes() AS changes"
    )?.changes;
  }
}
