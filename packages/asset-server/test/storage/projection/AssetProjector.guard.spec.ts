// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  syncHarness,
  type SyncHarness
} from "../../helpers/backend.ts";
import { bytes } from "../../helpers/bytes.ts";
import { failWrites } from "../../helpers/failWrites.ts";
import { sha256Hex } from "../../helpers/hash.ts";
import {
  failObjectWrites,
  readBackups,
  readObject
} from "../../helpers/backups.ts";

// CONSTANTS
const kChanges = {
  update: {
    apply: (harness: SyncHarness, assetId: string) => harness.update(assetId, "two"),
    files: { "a.txt": "two" }
  },
  rename: {
    apply: (harness: SyncHarness, assetId: string) => harness.rename(assetId, "b.txt"),
    files: { "b.txt": "external" }
  },
  remove: {
    apply: (harness: SyncHarness, assetId: string) => harness.remove(assetId),
    files: {}
  }
};

describe("AssetProjector — external edits", () => {
  for (const [name, { apply, files }] of Object.entries(kChanges)) {
    test(`${name} backs up an external edit, and waits for the backup`, async() => {
      await using harness = await syncHarness();
      const { source, projector, state } = harness;
      const { assetId } = await harness.create("a.txt", "one");
      await projector.flush();
      await source.write("a.txt", bytes("external"));

      {
        using _failing = failObjectWrites(source);
        await apply(harness, assetId);
        await projector.flush();

        assert.deepEqual(await harness.files(), { "a.txt": "external" });
        assert.match(state.failure(assetId)?.reason ?? "", /disk full/);
      }
      await projector.flush();

      const hash = sha256Hex(bytes("external"));
      const [{ createdAt: _, ...entry }, ...others] = await readBackups(source);
      assert.deepEqual(await harness.files(), files);
      assert.strictEqual(state.failure(assetId), undefined);
      assert.strictEqual(await readObject(source, hash), "external");
      assert.deepEqual(others, []);
      assert.deepEqual(entry, {
        assetId,
        path: "a.txt",
        reason: "external-edit",
        hash,
        size: 8
      });
    });
  }

  test("backs up an external edit once while its replacement keeps failing", async() => {
    await using harness = await syncHarness();
    const { source, projector } = harness;
    const { assetId } = await harness.create("a.txt", "one");
    await projector.flush();
    await source.write("a.txt", bytes("external"));
    const failing = failWrites(source, "a.txt");

    await harness.update(assetId, "two");
    await projector.flush();
    await projector.flush();
    failing.restore();
    await projector.flush();

    assert.deepEqual(await harness.files(), { "a.txt": "two" });
    assert.strictEqual((await readBackups(source)).length, 1);
  });

  test("backs up nothing when the file holds what was projected", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.txt", "one");
    await harness.projector.flush();

    await harness.update(assetId, "two");
    await harness.projector.flush();

    assert.deepEqual(await readBackups(harness.source), []);
  });
});
