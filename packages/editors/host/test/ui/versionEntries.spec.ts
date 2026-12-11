// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { versionEntries } from "#src/ui/versionEntries.ts";
import {
  assetTag,
  fakeTags
} from "../helpers/session/catalog.ts";

describe("versionEntries", () => {
  test("starts with the current version, then tags and restore points newest first", async() => {
    const { catalog, tags } = fakeTags();
    catalog.stored = [
      assetTag("v1", 2),
      {
        ...assetTag("v2", 5),
        message: "before lighting"
      },
      assetTag("restore/4", 4)
    ];
    await tags.load();

    const entries = versionEntries(tags);

    assert.deepEqual(
      entries.map(({ name, label, restorePoint }) => [name, label, restorePoint]),
      [
        [null, "Current", false],
        ["v2", "v2", false],
        ["v1", "v1", false],
        ["restore/4", "Before restore", true]
      ]
    );
    assert.match(entries[1].detail, / · before lighting$/);
    assert.ok(Object.isFrozen(entries[1]));
  });

  test("offers the current version alone before any tag", () => {
    const { tags } = fakeTags();

    assert.deepEqual(
      versionEntries(tags).map((entry) => entry.name),
      [null]
    );
  });
});
