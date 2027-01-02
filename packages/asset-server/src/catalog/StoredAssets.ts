// Import Third-party Dependencies
import type { AssetRecord } from "@jolly-pixel/asset";
import type { AssetSource } from "@jolly-pixel/asset-source";
import {
  Err,
  Ok,
  type Result
} from "@openally/result";

// Import Internal Dependencies
import type { CatalogProjection } from "./CatalogProjection.ts";
import type { AssetKindRegistry } from "../model/kinds/AssetKindRegistry.ts";
import { AssetPartFiles } from "../storage/AssetPartFiles.ts";
import { UnknownAssetError } from "../storage/writer/errors/UnknownAssetError.ts";

export interface StoredAssetsOptions {
  catalog: CatalogProjection;
  kinds: AssetKindRegistry;
  source: AssetSource;
}

export interface StoredAsset {
  readonly record: AssetRecord;
  readonly content: Uint8Array;
}

export class StoredAssets {
  #catalog: CatalogProjection;
  #kinds: AssetKindRegistry;
  #source: AssetSource;
  #partFiles: AssetPartFiles;

  constructor(
    options: StoredAssetsOptions
  ) {
    this.#catalog = options.catalog;
    this.#kinds = options.kinds;
    this.#source = options.source;
    this.#partFiles = new AssetPartFiles(options.kinds);
  }

  async read(
    assetId: string
  ): Promise<Result<StoredAsset, UnknownAssetError>> {
    const record = this.#catalog.record(assetId);
    if (record === undefined) {
      const error = new UnknownAssetError(assetId);

      return Err(error);
    }

    return Ok({
      record,
      content: await this.#source.read(record.path.toString())
    });
  }

  async readParts(
    asset: StoredAsset
  ): Promise<ReadonlyMap<string, Uint8Array> | undefined> {
    const { record, content } = asset;
    const kind = record.kind.value;
    const declared = this.#kinds.has(kind) ?
      this.#kinds.get(kind).parts :
      undefined;
    const extension = this.#partFiles.extension(kind);
    if (declared === undefined || extension === null) {
      return undefined;
    }

    let listed: Iterable<string>;
    try {
      listed = declared.list(content);
    }
    catch {
      return undefined;
    }

    const assetPath = record.path.toString();
    const parts = new Map<string, Uint8Array>();
    for (const partId of listed) {
      const path = this.#partFiles.path(assetPath, extension, partId);
      if (await this.#source.exists(path)) {
        parts.set(partId, await this.#source.read(path));
      }
    }

    return parts;
  }
}
