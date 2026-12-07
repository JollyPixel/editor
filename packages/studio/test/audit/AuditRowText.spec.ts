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
import { AuditRowText } from "../../src/audit/AuditRowText.ts";

// CONSTANTS
const kActor: AuditActor = {
  key: "user:alice-id",
  id: "alice-id",
  name: "Alice",
  kind: "user"
};

describe("AuditRowText", () => {
  test("describes an edit run and lists its facts", () => {
    const text = new AuditRowText({
      id: 1,
      type: "edits",
      actor: kActor,
      asset: {
        id: "asset-1",
        path: "levels/forest"
      },
      count: 18,
      from: 0,
      to: 42 * 60_000,
      versions: {
        from: "history/1",
        to: "history/2"
      },
      summary: "214 voxels placed"
    });

    assert.equal(text.action, "edited levels/forest");
    assert.equal(text.detail, "18 changes over 42 min: 214 voxels placed");
    assert.deepEqual(text.facts, [
      { label: "Asset", value: "levels/forest" },
      { label: "Changes", value: "18 changes over 42 min" },
      { label: "Summary", value: "214 voxels placed" },
      { label: "Versions", value: "Kept" }
    ]);
  });

  test("leaves out facts a row does not have", () => {
    const text = new AuditRowText({
      id: 1,
      type: "asset",
      action: "created",
      actor: kActor,
      asset: {
        id: "asset-1",
        path: "art/crate"
      },
      at: 10
    });

    assert.deepEqual(text.facts, [
      { label: "Asset", value: "art/crate" }
    ]);
  });

  test("names the settings section and the account change", () => {
    const settings: AuditRow = {
      id: 1,
      type: "settings",
      actor: kActor,
      at: 10,
      section: "loop",
      before: {},
      after: {}
    };
    const account: AuditRow = {
      id: 2,
      type: "account",
      actor: kActor,
      at: 10,
      activity: {
        type: "role-changed",
        username: "bob",
        from: "viewer",
        to: "editor"
      }
    };

    assert.equal(new AuditRowText(settings).action, "changed the game loop settings");
    assert.deepEqual(new AuditRowText(settings).facts, [
      { label: "Section", value: "Game loop settings" }
    ]);
    assert.deepEqual(new AuditRowText(account).facts, [
      { label: "Person", value: "bob" },
      { label: "Role", value: "viewer → editor" }
    ]);
  });
});
