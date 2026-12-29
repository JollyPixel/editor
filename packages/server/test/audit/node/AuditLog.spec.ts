// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { settingsEntry } from "#src/audit/node/AuditEntry.ts";
import {
  AUDIT_DATABASE_FILE,
  AuditLog
} from "#src/audit/node/AuditLog.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

describe("AuditLog", () => {
  test("keeps its rows when reopened from disk", async() => {
    await using folder = await TempFolder.create();
    const location = folder.join(AUDIT_DATABASE_FILE);
    const entry = settingsEntry({
      type: "user",
      id: "alice"
    }, {
      section: "game",
      before: { start: null },
      after: { start: "arena" }
    }, 1000);
    {
      using audit = await AuditLog.open(location);
      audit.record(entry);
    }

    using reopened = await AuditLog.open(location);
    const rows = reopened.page({ withoutAccounts: false }, 10);

    assert.deepEqual(rows.map((row) => row.entry), [entry]);
  });
});
