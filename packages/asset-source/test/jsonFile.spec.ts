// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  MemoryAssetSource,
  readJsonFile,
  writeJsonFile
} from "#src/index.ts";
import {
  bytes,
  text
} from "./helpers/bytes.ts";

test("writeJsonFile writes indented JSON that readJsonFile parses", async() => {
  const source = new MemoryAssetSource();

  await writeJsonFile(source, "a.json", { a: 1 });

  assert.strictEqual(text(await source.read("a.json")), "{\n  \"a\": 1\n}\n");
  assert.deepEqual(await readJsonFile(source, "a.json"), { a: 1 });
});

test("readJsonFile returns null only for a missing or malformed file", async() => {
  const source = new MemoryAssetSource([["broken.json", bytes("{")]]);

  assert.strictEqual(await readJsonFile(source, "missing.json"), null);
  assert.strictEqual(await readJsonFile(source, "broken.json"), null);
  await assert.rejects(
    () => readJsonFile(source, "../outside.json"),
    { name: "AssetPathEscapeError" }
  );
});
