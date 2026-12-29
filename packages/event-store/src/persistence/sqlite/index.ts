// Import Third-party Dependencies
import type { SqliteDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import type {
  EventDataMap,
  TypedEventStore
} from "../../EventStore.ts";
import { createEventStore } from "../createEventStore.ts";
import { openEventDatabase } from "./database.ts";
import { SqliteEventLog } from "./log.ts";

export async function createSqliteEventStore<
  TMap extends EventDataMap = EventDataMap
>(
  database?: string | SqliteDatabase
): Promise<TypedEventStore<TMap>> {
  return createEventStore<TMap>(
    new SqliteEventLog(await openEventDatabase(database))
  );
}
