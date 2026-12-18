// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { CodeFile } from "../../loc/CodeFile.ts";
import { LineTally } from "../../loc/LineTally.ts";

describe("LineTally", () => {
  const tally = new LineTally([
    CodeFile.parse("packages/ui/README.md", "a"),
    CodeFile.parse("packages/ui/src/a.ts", "a\nb"),
    CodeFile.parse("packages/ui/src/b.ts", "a")
  ].filter((file) => file !== null));

  it("counts its files and lines", () => {
    assert.equal(tally.files, 3);
    assert.equal(tally.lines, 4);
  });

  it("groups files from the most lines to the fewest", () => {
    const rows = Array.from(tally.by("category"), ([name, { files, lines }]) => [name, files, lines]);

    assert.deepEqual(rows, [
      ["Front", 2, 3],
      ["Docs", 1, 1]
    ]);
  });

  it("orders groups with as many lines by name", () => {
    const tied = new LineTally([
      CodeFile.parse("packages/ui/src/a.ts", "a"),
      CodeFile.parse("packages/color/src/a.ts", "a")
    ].filter((file) => file !== null));

    assert.deepEqual([...tied.by("workspace").keys()], ["packages/color", "packages/ui"]);
  });

  it("groups again within a group", () => {
    const categories = tally.by("workspace").get("packages/ui")?.by("category");

    assert.equal(categories?.get("Front")?.lines, 3);
    assert.equal(categories?.get("Tests"), undefined);
  });

  it("has no lines and no rows without files", () => {
    const empty = new LineTally([]);

    assert.equal(empty.lines, 0);
    assert.equal(empty.by("kind").size, 0);
  });
});
