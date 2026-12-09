// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import type { AccountActivity } from "@jolly-pixel/accounts";
import type { SqliteDatabase } from "@jolly-pixel/accounts/node";

// Import Internal Dependencies
import {
  accountEntry,
  settingsEntry,
  type AuditEntry,
  type SettingsChange
} from "./AuditEntry.ts";

// CONSTANTS
const kSettingsChanged = "settings.changed";
const kAccountEventPrefix = "account.";

interface LegacyEvent {
  event_type: string;
  event_data: string;
  actor: string;
  created_at: string;
}

export function migrateLegacyEvents(
  db: SqliteDatabase,
  record: (entry: AuditEntry) => void
): void {
  const legacy = db.get(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'events'"
  );
  if (legacy === undefined) {
    return;
  }

  const events = db.all<LegacyEvent>(`
    SELECT event_type, event_data, actor, created_at
    FROM events
    ORDER BY event_id
  `);
  for (const event of events) {
    const entry = legacyEntry(event);
    if (entry !== null) {
      record(entry);
    }
  }
  db.exec("DROP TABLE events; DROP TABLE IF EXISTS tags;");
}

function legacyEntry(
  event: LegacyEvent
): AuditEntry | null {
  const at = Date.parse(event.created_at);
  const data: unknown = JSON.parse(event.event_data);
  if (event.event_type === kSettingsChanged) {
    return settingsEntry(
      JSON.parse(event.actor) as EventStore.Actor,
      data as SettingsChange,
      at
    );
  }
  if (event.event_type.startsWith(kAccountEventPrefix)) {
    return accountEntry(data as AccountActivity, at);
  }

  return null;
}
