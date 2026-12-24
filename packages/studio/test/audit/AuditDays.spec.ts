// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { auditDays } from "../../src/audit/AuditDays.ts";
import { AuditFilters } from "../../src/audit/AuditFilters.ts";
import { auditRow } from "../helpers/auditRow.ts";

function folderRow(
  ...date: [year: number, month: number, day: number, hours: number, minutes: number]
) {
  return auditRow({
    type: "folder",
    action: "created",
    at: new Date(...date).getTime(),
    path: "art"
  });
}

describe("auditDays", () => {
  const now = new Date(2026, 11, 7, 15, 0).getTime();

  test("groups consecutive rows by local day, naming the recent and dating the others", () => {
    const days = auditDays([
      folderRow(2026, 11, 7, 14, 32),
      folderRow(2026, 11, 7, 0, 5),
      folderRow(2026, 11, 6, 23, 59),
      folderRow(2026, 11, 3, 10, 0),
      folderRow(2025, 5, 1, 12, 0)
    ], now);
    const older = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(new Date(2026, 11, 3));

    assert.deepEqual(days.map((day) => day.rows.length), [2, 1, 1, 1]);
    assert.deepEqual(
      days.slice(0, 3).map((day) => day.label),
      ["Today", "Yesterday", older.charAt(0).toLocaleUpperCase() + older.slice(1)]
    );
    assert.match(days[3].label, /2025/);
  });

  test("dates an edit run by its last edit", () => {
    const [only] = auditDays([auditRow({
      type: "edits",
      asset: { id: "asset-1", path: "levels/forest" },
      count: 3,
      from: new Date(2026, 11, 6, 23, 58).getTime(),
      to: new Date(2026, 11, 7, 0, 2).getTime(),
      versions: null,
      summary: null
    })], now);

    assert.equal(only.label, "Today");
  });
});

describe("AuditFilters", () => {
  test("queries whole local days and drops the filters left blank or malformed", () => {
    const filters = AuditFilters.NONE
      .with({ actor: "alice-id", category: "accounts", from: "2026-12-06" })
      .with({ actor: "", to: "2026-12-07" });

    assert.deepEqual(filters.data, {
      category: "accounts",
      from: "2026-12-06",
      to: "2026-12-07"
    });
    assert.deepEqual(filters.toQuery("cursor"), {
      cursor: "cursor",
      actor: undefined,
      asset: undefined,
      category: "accounts",
      from: new Date(2026, 11, 6).getTime(),
      to: new Date(2026, 11, 8).getTime() - 1
    });
    assert.equal(new AuditFilters({ to: "tomorrow" }).toQuery().to, undefined);
  });
});
