// Import Third-party Dependencies
import type { AssetSource } from "@jolly-pixel/asset-source";

export interface ProjectStorage {
  assets(projectId: string): AssetSource;
  remove(projectId: string): Promise<void>;
}
