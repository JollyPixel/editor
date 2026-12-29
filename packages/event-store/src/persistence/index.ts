// Import Third-party Dependencies
import type { SqliteDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import type {
  EventDataMap,
  TypedEventStore
} from "../EventStore.ts";
import { createMemoryEventStore } from "./memory/index.ts";
import {
  createIndexedDbEventStore,
  destroyIndexedDbEventStore
} from "./indexeddb/index.ts";

export type { IndexedDbEventStoreOptions } from "./indexeddb/index.ts";

export const persistence = {
  memory: createMemoryEventStore,
  indexeddb: Object.assign(createIndexedDbEventStore, {
    destroy: destroyIndexedDbEventStore
  }),
  sqlite: async<
    TMap extends EventDataMap = EventDataMap
  >(
    database?: string | SqliteDatabase
  ): Promise<TypedEventStore<TMap>> => {
    const { createSqliteEventStore } = await import("./sqlite/index.ts");

    return createSqliteEventStore<TMap>(database);
  }
} as const;

export { EventLogClosedError } from "./errors/EventLogClosedError.ts";
export { EventVersionConflictError } from "./errors/EventVersionConflictError.ts";
export { EventTagConflictError } from "./errors/EventTagConflictError.ts";
export { UnknownEventError } from "./errors/UnknownEventError.ts";
