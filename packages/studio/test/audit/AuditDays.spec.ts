// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AuditRow } from "@jolly-pixel/server";

// Import Internal Dependencies
import { auditDays } from "../../src/audit/AuditDays.ts";

// CONSTANTS
const kNow = new Date(2026, 11, 7, 15, 0).getTime();

function folderRow(
  at: number
): AuditRow {
  return {
    id: at,
    type: "folder",
    action: "created",
    actor: {
      key: "user:alice-id",
      id: "alice-id",
      name: "Alice",
      kind: "user"
    },
    at,
    path: "art"
  };
}

describe("auditDays", () => {
  test("groups consecutive rows by local day, labelling today and yesterday", () => {
    const rows = [
      folderRow(new Date(2026, 11, 7, 14, 32).getTime()),
      folderRow(new Date(2026, 11, 7, 0, 5).getTime()),
      folderRow(new Date(2026, 11, 6, 23, 59).getTime()),
      folderRow(new Date(2026, 11, 3, 10, 0).getTime())
    ];

    const days = auditDays(rows, kNow);

    assert.deepEqual(
      days.map((day) => day.rows.length),
      [2, 1, 1]
    );
    assert.equal(days[0].label, "Today");
    assert.equal(days[1].label, "Yesterday");
    const older = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(new Date(2026, 11, 3));
    assert.equal(
      days[2].label,
      older.charAt(0).toLocaleUpperCase() + older.slice(1)
    );
  });

  test("adds the year to days of another year", () => {
    const day = new Date(2025, 5, 1, 12, 0);

    const [only] = auditDays([folderRow(day.getTime())], kNow);

    assert.match(only.label, /2025/);
  });

  test("dates an edit run by its last edit", () => {
    const row: AuditRow = {
      id: 1,
      type: "edits",
      actor: {
        key: "user:alice-id",
        id: "alice-id",
        name: "Alice",
        kind: "user"
      },
      asset: {
        id: "asset-1",
        path: "levels/forest"
      },
      count: 3,
      from: new Date(2026, 11, 6, 23, 58).getTime(),
      to: new Date(2026, 11, 7, 0, 2).getTime(),
      versions: null,
      summary: null
    };

    const [only] = auditDays([row], kNow);

    assert.equal(only.label, "Today");
  });
});
