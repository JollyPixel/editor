// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";

// Import Internal Dependencies
import {
  AUDIT_DATABASE_FILE,
  AuditLog
} from "#src/audit/node/AuditLog.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

describe("AuditLog", () => {
  test("moves the rows of an audit log written as an event store, once", async() => {
    await using folder = await TempFolder.create();
    const location = folder.join(AUDIT_DATABASE_FILE);
    const legacy = await EventStore.persistence.sqlite(location);
    const removed = {
      type: "removed",
      actorId: "alice",
      accountId: "bob",
      username: "Bob"
    };
    const change = {
      section: "game",
      before: { start: null },
      after: { start: "arena" }
    };
    for (const [assetType, eventType, eventData] of [
      ["settings", "settings.changed", change],
      ["account", "account.removed", removed],
      ["other", "other.event", {}]
    ] as const) {
      (await legacy.writer.append({
        assetType,
        assetId: assetType,
        eventType,
        eventData,
        actor: {
          type: "user",
          id: "alice"
        }
      })).unwrap();
    }
    await legacy.close();

    for (const opening of ["first", "second"]) {
      using audit = await AuditLog.open(location);
      const rows = audit.page({ withoutAccounts: false }, 10);

      assert.partialDeepStrictEqual(rows.map(({ entry }) => entry), [
        { type: "account", activity: removed },
        { type: "settings", change }
      ], opening);
      assert.equal(rows.length, 2, opening);
    }
  });
});
