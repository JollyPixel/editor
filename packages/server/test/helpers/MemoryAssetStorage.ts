// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import type { AssetStorage } from "#src/storage/node/AssetStorage.ts";

export class MemoryAssetStorage implements AssetStorage {
  readonly sources = new Map<string, MemoryAssetSource>();

  open(
    projectId: string
  ): MemoryAssetSource {
    const source = this.sources.get(projectId) ?? new MemoryAssetSource();
    this.sources.set(projectId, source);

    return source;
  }

  async remove(
    projectId: string
  ): Promise<void> {
    this.sources.delete(projectId);
  }
}
