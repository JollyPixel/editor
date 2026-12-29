// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  MemoryAssetSource,
  writeJsonFile
} from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { AssetBackups } from "#src/storage/AssetBackups.ts";
import { bytes } from "../helpers/bytes.ts";
import { sha256Hex } from "../helpers/hash.ts";
import { recordingLogger } from "../helpers/logger.ts";
import {
  BACKUP_LEDGER,
  readBackups,
  readObject
} from "../helpers/backups.ts";

describe("AssetBackups", () => {
  test("keeps one object per content and records every backup", async() => {
    const source = new MemoryAssetSource();
    const data = bytes("pixels");
    const hash = sha256Hex(data);
    const tagged = {
      assetId: "a1",
      path: "a.pixelart",
      reason: "tag",
      tag: { name: "v1", message: "First pass" }
    } as const;
    const edited = {
      assetId: "a1",
      path: "b.pixelart",
      reason: "external-edit"
    } as const;

    await new AssetBackups(source).add(data, tagged);
    await new AssetBackups(source).add(data, edited);

    assert.strictEqual(await readObject(source, hash), "pixels");
    assert.deepEqual(
      (await readBackups(source)).map(({ createdAt: _, ...entry }) => entry),
      [
        { ...tagged, hash, size: 6 },
        { ...edited, hash, size: 6 }
      ]
    );
  });

  test("records a backup once when saving the ledger failed before", async(t) => {
    const source = new MemoryAssetSource();
    const backups = new AssetBackups(source);
    const edited = {
      assetId: "a1",
      path: "a.txt",
      reason: "external-edit"
    } as const;
    const failing = t.mock.method(
      source,
      "write",
      () => Promise.reject(new Error("offline"))
    );
    await assert.rejects(backups.add(bytes("x"), edited), /offline/);
    failing.mock.restore();

    await backups.add(bytes("x"), edited);

    assert.strictEqual((await readBackups(source)).length, 1);
  });

  test("records an external edit once until the file changes again, across restarts", async() => {
    const source = new MemoryAssetSource();
    const edited = {
      assetId: "a1",
      path: "a.txt",
      reason: "external-edit"
    } as const;

    for (const content of ["x", "x", "y", "x"]) {
      await new AssetBackups(source).add(bytes(content), edited);
    }
    await new AssetBackups(source).add(bytes("x"), {
      ...edited,
      path: "b.txt"
    });

    assert.deepEqual(
      (await readBackups(source)).map(({ path, hash }) => [path, hash]),
      [
        ["a.txt", sha256Hex(bytes("x"))],
        ["a.txt", sha256Hex(bytes("y"))],
        ["a.txt", sha256Hex(bytes("x"))],
        ["b.txt", sha256Hex(bytes("x"))]
      ]
    );
  });

  test("drops malformed ledger entries with a warning", async() => {
    const source = new MemoryAssetSource();
    const kept = {
      hash: "ab12",
      size: 1,
      assetId: "a1",
      path: "a.txt",
      reason: "tag",
      tag: { name: "v1" },
      createdAt: "2026-10-11T12:00:00.000Z"
    };
    await writeJsonFile(source, BACKUP_LEDGER, {
      version: 1,
      entries: [kept, { ...kept, reason: "unknown" }, { hash: "cd34" }]
    });
    const { logger, records } = recordingLogger();

    await new AssetBackups(source, logger).add(bytes("x"), {
      assetId: "a2",
      path: "b.txt",
      reason: "external-edit"
    });

    assert.deepEqual(
      (await readBackups(source)).map((entry) => entry.assetId),
      ["a1", "a2"]
    );
    assert.deepEqual(
      records.map(({ level, metadata }) => [level, metadata.dropped]),
      [["warn", 2]]
    );
  });
});
