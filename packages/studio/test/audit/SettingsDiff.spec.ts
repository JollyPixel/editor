// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SettingsDiff } from "../../src/audit/SettingsDiff.ts";

describe("SettingsDiff", () => {
  test("lists changed leaves by dotted key and counts the unchanged ones", () => {
    const diff = new SettingsDiff(
      {
        gravity: { x: 0, y: -9.81 },
        substeps: 2,
        debug: false
      },
      {
        gravity: { x: 0, y: -14 },
        substeps: 4,
        debug: false
      }
    );

    assert.deepEqual(diff.changed, [
      { key: "gravity.y", before: "-9.81", after: "-14" },
      { key: "substeps", before: "2", after: "4" }
    ]);
    assert.equal(diff.unchanged, 2);
  });

  test("shows added and removed keys as unset", () => {
    const diff = new SettingsDiff(
      { start: "scenes/main" },
      { maxCatchUp: 5 }
    );

    assert.deepEqual(diff.changed, [
      { key: "start", before: "scenes/main", after: "unset" },
      { key: "maxCatchUp", before: "unset", after: "5" }
    ]);
    assert.equal(diff.unchanged, 0);
  });

  test("compares arrays and nulls as whole values", () => {
    const diff = new SettingsDiff(
      { roles: ["admin", "editor"], start: null },
      { roles: ["admin", "editor", "viewer"], start: null }
    );

    assert.deepEqual(diff.changed, [
      {
        key: "roles",
        before: "[\"admin\",\"editor\"]",
        after: "[\"admin\",\"editor\",\"viewer\"]"
      }
    ]);
    assert.equal(diff.unchanged, 1);
  });

  test("lists only the new keys of a section saved for the first time", () => {
    const diff = new SettingsDiff({}, { substeps: 4 });

    assert.deepEqual(diff.changed, [
      { key: "substeps", before: "unset", after: "4" }
    ]);
    assert.equal(diff.unchanged, 0);
  });

  test("diffs values that are not objects under one key", () => {
    const diff = new SettingsDiff(30, null);

    assert.deepEqual(diff.changed, [
      { key: "value", before: "30", after: "none" }
    ]);
  });
});
