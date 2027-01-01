// Import Third-party Dependencies
import type { AssetSource } from "@jolly-pixel/asset-source";
import type { ReplicaClient } from "@jolly-pixel/sqlite";
import * as z from "zod";

// Import Internal Dependencies
import { PROJECT_SLUG_PATTERN } from "../../projects/api.ts";

// CONSTANTS
export const PROJECT_RECORD_SCHEMA = z.object({
  version: z.literal(1),
  id: z.uuid(),
  slug: z.string().regex(PROJECT_SLUG_PATTERN),
  archived: z.boolean(),
  file: z.looseObject({
    version: z.literal(1)
  })
});

export type ProjectRecord = z.infer<typeof PROJECT_RECORD_SCHEMA>;

export interface UnreadableRecord {
  key: string;
  error: unknown;
}

export interface StoredRecords {
  readable: ProjectRecord[];
  unreadable: UnreadableRecord[];
}

export interface ProjectStorage {
  assets(projectId: string): AssetSource;
  events(projectId: string): Promise<ReplicaClient>;
  saveRecord(record: ProjectRecord): Promise<void>;
  records(): Promise<StoredRecords>;
  remove(projectId: string): Promise<void>;
}
