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
    for (const [before, after, changed, unchanged] of [
      [
        { gravity: { x: 0, y: -9.81 }, substeps: 2, debug: false },
        { gravity: { x: 0, y: -14 }, substeps: 4, debug: false },
        [["gravity.y", "-9.81", "-14"], ["substeps", "2", "4"]],
        2
      ],
      [
        { start: "scenes/main" },
        { maxCatchUp: 5 },
        [["start", "scenes/main", "unset"], ["maxCatchUp", "unset", "5"]],
        0
      ],
      [
        { roles: ["admin", "editor"], start: null },
        { roles: ["admin"], start: null },
        [["roles", "[\"admin\",\"editor\"]", "[\"admin\"]"]],
        1
      ],
      [{}, { layers: {} }, [["layers", "unset", "{}"]], 0],
      [30, null, [["value", "30", "none"]], 0],
      [undefined, 30, [["value", "unset", "30"]], 0]
    ]) {
      const diff = new SettingsDiff(before, after);

      assert.deepEqual(diff.changed.map((line) => [line.key, line.before, line.after]), changed);
      assert.equal(diff.unchanged, unchanged);
    }
  });
});
