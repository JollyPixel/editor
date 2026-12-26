// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import { ModelFileDocument } from "@jolly-pixel/asset.model/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  ModelFile,
  type ModelFileCatalog
} from "#src/file/ModelFile.ts";
import type { ModelCatalog } from "#src/preview/ModelResources.ts";

type CatalogEvents = {
  change: () => void;
  rights: () => void;
};

export class FakeModelCatalog extends Emitter<CatalogEvents> implements ModelCatalog, ModelFileCatalog {
  readonly replacements: unknown[][] = [];
  replaced = true;
  rights = new Set<string>();

  #records = new Map<string, AssetRecordData>();
  #contents = new Map<string, Uint8Array>();

  add(
    path: string,
    content?: Uint8Array,
    id = `asset-${this.#records.size + 1}`
  ): this {
    this.#records.set(id, { id, kind: "binary", path });
    if (content !== undefined) {
      this.#contents.set(id, content);
    }
    this.emit("change");

    return this;
  }

  record(
    assetId: string
  ): AssetRecordData | undefined {
    return this.#records.get(assetId);
  }

  records(): IterableIterator<AssetRecordData> {
    return this.#records.values();
  }

  async read(
    assetId: string
  ): Promise<Uint8Array> {
    const content = this.#contents.get(assetId);
    if (content === undefined) {
      throw new Error(`No content for asset "${assetId}".`);
    }

    return content;
  }

  async replace(
    ...replacement: unknown[]
  ) {
    this.replacements.push(replacement);

    return { replaced: this.replaced };
  }

  can(
    event: string
  ): boolean {
    return this.rights.has(event);
  }
}

export function modelFile(
  path: string,
  bytes: Uint8Array | null = null
) {
  const catalog = new FakeModelCatalog();
  const document = new ModelFileDocument();
  if (bytes !== null) {
    document.load(bytes);
  }
  const targetRecord = { id: "model-1", path };

  return {
    catalog,
    document,
    file: new ModelFile({ targetRecord, catalog }, document)
  };
}
