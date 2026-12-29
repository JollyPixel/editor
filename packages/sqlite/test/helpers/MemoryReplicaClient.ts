// Import Node.js Dependencies
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";

// Import Third-party Dependencies
import type {
  FileInfo,
  LTXFilesOptions,
  OpenLTXFileOptions,
  WriteLTXFileOptions
} from "@platformatic/sqlite-js-stream";

// Import Internal Dependencies
import type { ReplicaClient } from "#src/index.ts";

interface StoredFile {
  info: FileInfo;
  bytes: Buffer;
}

export class MemoryReplicaClient implements ReplicaClient {
  readonly files = new Map<string, StoredFile>();
  isDown = false;
  uploadedBytes = 0;
  setLogger = (): void => undefined;
  onWrite: () => void | Promise<void> = () => undefined;

  type(): string {
    return "memory";
  }

  async init(): Promise<void> {
    return undefined;
  }

  levels(): number[] {
    return Array.from(this.files.values(), ({ info }) => info.level).sort();
  }

  async* ltxFiles(
    options: LTXFilesOptions
  ): AsyncIterableIterator<FileInfo> {
    this.#requireUp();
    yield* Array.from(this.files.values(), ({ info }) => info)
      .filter((info) => info.level === options.level && info.minTXID >= options.seek)
      .sort((left, right) => Number(left.minTXID - right.minTXID));
  }

  async openLtxFile(
    options: OpenLTXFileOptions
  ): Promise<Readable> {
    this.#requireUp();
    const file = this.files.get(fileKey(options));
    if (file === undefined) {
      throw new Error("no such file");
    }
    const { offset, size } = options;

    return Readable.from([
      file.bytes.subarray(offset, size === 0 ? undefined : offset + size)
    ]);
  }

  async writeLtxFile(
    options: WriteLTXFileOptions,
    body: AsyncIterable<Uint8Array | string>
  ): Promise<FileInfo> {
    this.#requireUp();
    const bytes = await buffer(Readable.from(body));
    await this.onWrite();
    const info = {
      ...options,
      size: bytes.byteLength,
      createdAt: Date.now()
    };
    this.files.set(fileKey(options), {
      info,
      bytes
    });
    this.uploadedBytes += bytes.byteLength;

    return info;
  }

  async deleteLtxFiles(
    infos: FileInfo[]
  ): Promise<void> {
    for (const info of infos) {
      this.files.delete(fileKey(info));
    }
  }

  async deleteAll(): Promise<void> {
    this.files.clear();
  }

  #requireUp(): void {
    if (this.isDown) {
      throw new Error("the replica is down");
    }
  }
}

function fileKey(
  file: WriteLTXFileOptions
): string {
  return `${file.level}/${file.minTXID}-${file.maxTXID}`;
}
