// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import { DistSnapshot } from "../../../vite/pages/DistSnapshot.ts";
import { TempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kBuiltAt = new Date("2026-01-01T00:00:00.000Z");
const kReadAt = new Date("2026-01-01T02:00:00.000Z");
const kBundle = path.join("assets", "index.js");
const kChunk = path.join("assets", "chunk.js");

describe("DistSnapshot", () => {
  test("reports each rewritten, added or removed file once, and no read", async() => {
    await using dist = await TempDir.create({
      "index.html": "page",
      [kBundle]: "bundle"
    });
    const index = dist.path("index.html");
    await fs.utimes(index, kBuiltAt, kBuiltAt);
    const snapshot = new DistSnapshot(dist.root);
    function updates(
      ...files: string[]
    ): boolean[] {
      return files.map((file) => snapshot.update(file));
    }

    assert.deepEqual(updates("index.html", "assets", kBundle), [false, false, false]);

    await fs.utimes(index, kReadAt, kBuiltAt);
    assert.deepEqual(updates("index.html"), [false], "read");
    await fs.utimes(index, kReadAt, kReadAt);
    assert.deepEqual(updates("index.html", "index.html"), [true, false], "rewritten");
    await dist.write(kChunk, "chunk");
    assert.deepEqual(updates(kChunk, kChunk), [true, false], "added");
    await fs.rm(dist.path(kChunk));
    assert.deepEqual(updates(kChunk, kChunk), [true, false], "removed");
  });
});
