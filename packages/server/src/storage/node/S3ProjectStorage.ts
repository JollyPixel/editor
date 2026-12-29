// Import Third-party Dependencies
import { ObjectAssetSource } from "@jolly-pixel/asset-source";
import type { ReplicaClient } from "@jolly-pixel/sqlite";
import { mapConcurrently } from "@jolly-pixel/utils";
import type { S3Client } from "@platformatic/fast-s3";

// Import Internal Dependencies
import {
  PROJECT_RECORD_SCHEMA,
  type ProjectRecord,
  type ProjectStorage
} from "./ProjectStorage.ts";
import { S3ObjectStore } from "./S3ObjectStore.ts";

// CONSTANTS
const kResponseTimeoutMs = 60_000;
const kDeleteConcurrency = 16;
const kReadConcurrency = 16;

export interface S3ProjectStorageOptions {
  bucket: string;
  /**
   * Folder of the bucket holding the projects.
   * @default the root of the bucket
   */
  prefix?: string;
  /**
   * URL of an S3-compatible service.
   * @default AWS
   */
  endpoint?: string;
  /**
   * Names the bucket in the path of the requests instead of their host.
   * @default false
   */
  pathStyle?: boolean;
}

export class S3ProjectStorage implements ProjectStorage, AsyncDisposable {
  static async open(
    options: S3ProjectStorageOptions
  ): Promise<S3ProjectStorage> {
    const { S3Client } = await import("@platformatic/fast-s3");

    return new S3ProjectStorage(
      new S3Client({
        endpoint: options.endpoint,
        forcePathStyle: options.pathStyle,
        headersTimeout: kResponseTimeoutMs,
        bodyTimeout: kResponseTimeoutMs
      }),
      options
    );
  }

  #client: S3Client;
  #bucket: string;
  #store: S3ObjectStore;
  #folder: string[];

  constructor(
    client: S3Client,
    options: Pick<S3ProjectStorageOptions, "bucket" | "prefix">
  ) {
    const { bucket, prefix = "" } = options;
    this.#client = client;
    this.#bucket = bucket;
    this.#store = new S3ObjectStore(client, bucket);
    this.#folder = prefix.split("/").filter((segment) => segment !== "");
  }

  assets(
    projectId: string
  ): ObjectAssetSource {
    return new ObjectAssetSource(this.#store, {
      prefix: `${this.#projectPrefix(projectId)}assets/`
    });
  }

  async events(
    projectId: string
  ): Promise<ReplicaClient> {
    const { S3ReplicaClient } = await import("@platformatic/sqlite-js-stream-s3");

    return new S3ReplicaClient({
      bucket: this.#bucket,
      prefix: `${this.#projectPrefix(projectId)}events`,
      client: this.#client
    });
  }

  async saveRecord(
    record: ProjectRecord
  ): Promise<void> {
    await this.#store.put(
      this.#recordKey(record.id),
      new TextEncoder().encode(JSON.stringify(record, null, 2))
    );
  }

  async records(): Promise<ProjectRecord[]> {
    const keys: string[] = [];
    for await (const key of this.#store.list(this.#path("records/"))) {
      keys.push(key);
    }
    const records = await mapConcurrently(keys, kReadConcurrency, async(key) => {
      const data = await this.#store.get(key);
      try {
        return PROJECT_RECORD_SCHEMA.parse(
          JSON.parse(new TextDecoder().decode(data ?? undefined))
        );
      }
      catch (error) {
        console.error("\"%s\" is not a project record", key, error);

        return null;
      }
    });

    return records.filter((record) => record !== null);
  }

  async remove(
    projectId: string
  ): Promise<void> {
    await this.#store.delete(this.#recordKey(projectId));
    const keys: string[] = [];
    for await (const key of this.#store.list(this.#projectPrefix(projectId))) {
      keys.push(key);
    }
    await mapConcurrently(
      keys,
      kDeleteConcurrency,
      (key) => this.#store.delete(key)
    );
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#client.close();
  }

  #projectPrefix(
    projectId: string
  ): string {
    return this.#path(`projects/${projectId}/`);
  }

  #recordKey(
    projectId: string
  ): string {
    return this.#path(`records/${projectId}.json`);
  }

  #path(
    name: string
  ): string {
    return [...this.#folder, name].join("/");
  }
}
