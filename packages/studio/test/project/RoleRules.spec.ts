// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { RoleRules } from "../../src/project/RoleRules.ts";

describe("RoleRules", () => {
  const spectator = RoleRules.from({
    "*.$join": "write",
    "*.$presence": "write",
    "*": "read"
  });

  test("match names the first rule whose pattern covers the key", () => {
    assert.deepEqual(spectator.match("voxelmap.$join"), {
      index: 0,
      rule: {
        pattern: "*.$join",
        right: "write"
      }
    });
    assert.equal(spectator.match("voxelmap.place")?.index, 2);
    const maps = RoleRules.from({ "voxelmap.*": "write" });
    assert.equal(maps.match("pixelart.draw"), null);
    assert.equal(maps.effective("pixelart.draw"), "void");
  });

  test("moves or removes a rule, and keeps one rule per pattern when adding or editing", () => {
    for (const [rules, expected] of [
      [spectator.move(2, 0), [["*", "read"], ["*.$join", "write"], ["*.$presence", "write"]]],
      [spectator.move(0, 9), [["*.$presence", "write"], ["*", "read"], ["*.$join", "write"]]],
      [spectator.move(9, 0), Object.entries(spectator.toJSON())],
      [spectator.remove(0), [["*.$presence", "write"], ["*", "read"]]],
      [spectator.withExact({ "*": "void" }), [["*", "void"], ["*.$join", "write"], ["*.$presence", "write"]]],
      [spectator.replace(0, { pattern: "*", right: "write" }), [["*", "write"], ["*.$presence", "write"]]]
    ] as const) {
      assert.deepEqual(Object.entries(rules.toJSON()), expected);
      assert.deepEqual([...rules].map(({ pattern, right }) => [pattern, right]), expected);
    }
  });

  test("a named right ignores every wildcard and reads only its exact rule", () => {
    const granted = spectator.withExact({ "studio.$settings": "read" });

    assert.equal(spectator.effective("studio.$settings"), "read");
    assert.equal(spectator.named("studio.$settings"), "void");
    assert.equal(granted.named("studio.$settings"), "read");
    assert.equal(granted.match("studio.$settings")?.index, 0);
  });
});
