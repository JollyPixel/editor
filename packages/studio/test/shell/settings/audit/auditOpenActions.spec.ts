// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  AuditActor,
  AuditRow
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { auditOpenActions } from "../../../../src/shell/settings/audit/auditOpenActions.ts";

// CONSTANTS
const kActor: AuditActor = {
  key: "user:alice-id",
  id: "alice-id",
  name: "Alice",
  kind: "user"
};
const kAsset = {
  id: "asset-1",
  path: "art/crate"
};

function targets(
  row: AuditRow
): [string, string | undefined][] {
  return auditOpenActions(row).map((open) => [open.action, open.target.tag]);
}

describe("auditOpenActions", () => {
  test("opens an edit run before and after while its versions are kept", () => {
    const run: AuditRow = {
      id: 1,
      type: "edits",
      actor: kActor,
      asset: kAsset,
      count: 2,
      from: 0,
      to: 10,
      versions: {
        from: "history/1",
        to: "history/2"
      },
      summary: null
    };

    assert.deepEqual(targets(run), [
      ["open-before", "history/1"],
      ["open-after", "history/2"]
    ]);
    assert.deepEqual(targets({ ...run, versions: null }), [
      ["open", undefined]
    ]);
  });

  test("opens a created tag, and the asset for a removed one", () => {
    const tag: AuditRow = {
      id: 1,
      type: "tag",
      action: "created",
      actor: kActor,
      asset: kAsset,
      at: 10,
      name: "v1"
    };

    assert.deepEqual(targets(tag), [["open-tag", "v1"]]);
    assert.deepEqual(targets({ ...tag, action: "deleted" }), [["open", undefined]]);
  });

  test("offers nothing for a deleted asset or a row without one", () => {
    const deleted: AuditRow = {
      id: 1,
      type: "asset",
      action: "deleted",
      actor: kActor,
      asset: kAsset,
      at: 10
    };
    const folder: AuditRow = {
      id: 2,
      type: "folder",
      action: "created",
      actor: kActor,
      at: 10,
      path: "art"
    };

    assert.deepEqual(auditOpenActions(deleted), []);
    assert.deepEqual(auditOpenActions(folder), []);
  });
});
