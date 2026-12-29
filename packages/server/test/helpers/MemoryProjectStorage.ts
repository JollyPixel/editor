// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import type { ProjectStorage } from "#src/storage/node/ProjectStorage.ts";

export class MemoryProjectStorage implements ProjectStorage {
  readonly sources = new Map<string, MemoryAssetSource>();

  assets(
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
