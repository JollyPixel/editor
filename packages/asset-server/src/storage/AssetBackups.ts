// Import Third-party Dependencies
import {
  SchemaParser,
  type Infer
} from "@jolly-pixel/network";
import {
  writeJsonFile,
  type AssetSource
} from "@jolly-pixel/asset-source";
import {
  type DistributiveOmit,
  sha256Hex,
  TaskChain
} from "@jolly-pixel/utils";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  silentLogger,
  type Logger
} from "../common/logger.ts";
import {
  BACKUP_LEDGER_PATH,
  BACKUP_OBJECTS_PATH
} from "./stateDirectory.ts";
import {
  keepValid,
  readStateFile,
  type StateFileParse
} from "./stateFile.ts";

// CONSTANTS
const kLedgerVersion = 1;
const kBackupShape = {
  hash: z.string(),
  size: z.int().check(z.minimum(0)),
  assetId: z.string(),
  path: z.string(),
  createdAt: z.string()
};
const kBackupEntrySchema = z.discriminatedUnion("reason", [
  z.object({
    ...kBackupShape,
    reason: z.literal("tag"),
    tag: z.object({
      name: z.string(),
      message: z.optional(z.string())
    })
  }),
  z.object({
    ...kBackupShape,
    reason: z.literal("external-edit")
  })
]);
const kLedgerParser = new SchemaParser(z.object({
  entries: z.array(z.unknown())
}));
const kEntryParser = new SchemaParser(kBackupEntrySchema);

export type BackupEntry = Infer<typeof kBackupEntrySchema>;
export type BackupInput = DistributiveOmit<
  BackupEntry,
  "hash" | "size" | "createdAt"
>;

interface BackupLedgerData {
  readonly version: typeof kLedgerVersion;
  readonly entries: BackupEntry[];
}

export class AssetBackups {
  #source: AssetSource;
  #logger: Logger;
  #entries: BackupEntry[] | null = null;
  #writes = new TaskChain();

  constructor(
    source: AssetSource,
    logger: Logger = silentLogger()
  ) {
    this.#source = source;
    this.#logger = logger;
  }

  async add(
    data: Uint8Array,
    input: BackupInput
  ): Promise<BackupEntry> {
    const hash = await sha256Hex(data);
    if (input.reason === "external-edit") {
      const latest = (await this.#writes.run(() => this.#load()))
        .findLast(({ assetId, path }) => assetId === input.assetId && path === input.path);
      if (latest?.reason === input.reason && latest.hash === hash) {
        return latest;
      }
    }

    await this.#source.writeIfAbsent(
      `${BACKUP_OBJECTS_PATH}/${hash.slice(0, 2)}/${hash.slice(2)}`,
      data
    );

    const entry: BackupEntry = {
      ...input,
      hash,
      size: data.byteLength,
      createdAt: new Date().toISOString()
    };
    await this.#writes.run(async() => {
      const ledger: BackupLedgerData = {
        version: kLedgerVersion,
        entries: [...await this.#load(), entry]
      };
      await writeJsonFile(this.#source, BACKUP_LEDGER_PATH, ledger);
      this.#entries = ledger.entries;
    });

    return entry;
  }

  async #load(): Promise<BackupEntry[]> {
    this.#entries ??= await readStateFile(
      this.#source,
      BACKUP_LEDGER_PATH,
      AssetBackups.parse,
      this.#logger
    );

    return this.#entries;
  }

  static parse(
    input: unknown
  ): StateFileParse<BackupEntry[]> {
    const ledger = kLedgerParser.parse(input);
    if (!ledger.ok) {
      return {
        data: [],
        dropped: 0
      };
    }

    const { entries, dropped } = keepValid(
      ledger.val.entries.entries(),
      kEntryParser
    );

    return {
      data: entries.map(([, entry]) => entry),
      dropped
    };
  }
}
