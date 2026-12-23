// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { EventTagConflictError } from "@jolly-pixel/event-store";

// Import Internal Dependencies
import {
  InvalidTagMessageError,
  InvalidTagNameError,
  TAG_MESSAGE_MAX_LENGTH,
  UnknownAssetError,
  UnknownTagError
} from "#src/index.ts";
import { ACTOR } from "../../helpers/backend.ts";
import {
  failObjectWrites,
  readBackups,
  readObject
} from "../../helpers/backups.ts";
import { bytes } from "../../helpers/bytes.ts";
import { sha256Hex } from "../../helpers/hash.ts";
import { recordingLogger } from "../../helpers/logger.ts";
import { tagHarness } from "../../helpers/tags.ts";

describe("AssetTags — create and list", () => {
  test("a tag captures the live state once it is flushed", async() => {
    await using harness = await tagHarness();
    await harness.increment(2);

    const tag = (await harness.tags.create({
      assetId: harness.assetId,
      name: "v1",
      message: "First pass",
      actor: ACTOR
    })).unwrap();

    assert.deepEqual(tag, {
      assetId: harness.assetId,
      name: "v1",
      message: "First pass",
      actor: ACTOR,
      createdAt: tag.createdAt,
      eventVersion: 4,
      path: "a.counter",
      hash: sha256Hex(bytes("2")),
      size: 1
    });
    assert.deepEqual(await harness.tags.list(harness.assetId), [tag]);
  });

  test("refuses a bad or used name, a long message and a deleted asset", async() => {
    await using harness = await tagHarness();
    assert.ok((await harness.tag("v1")).ok);

    assert.ok((await harness.tag("v1")).val instanceof EventTagConflictError);
    assert.ok((await harness.tag("restore/1")).val instanceof InvalidTagNameError);
    assert.ok(
      (await harness.tag("v2", "a".repeat(TAG_MESSAGE_MAX_LENGTH + 1))).val instanceof InvalidTagMessageError
    );
    await harness.sync.remove(harness.assetId);
    assert.ok((await harness.tag("v3")).val instanceof UnknownAssetError);
    assert.deepEqual(await harness.names(), ["v1"]);
  });

  test("lists tags in creation order with the path each was taken at", async() => {
    await using harness = await tagHarness();
    await harness.tag("v1");
    await harness.sync.rename(harness.assetId, "b.counter");
    await harness.increment();
    await harness.tag("v2");

    assert.deepEqual(
      (await harness.tags.list(harness.assetId)).map(({ name, path }) => [name, path]),
      [["v1", "a.counter"], ["v2", "b.counter"]]
    );
  });

  test("deletes a tag once", async() => {
    await using harness = await tagHarness();
    await harness.tag("v1");

    assert.ok((await harness.tags.delete(harness.assetId, "v1")).ok);
    assert.ok((await harness.tags.delete(harness.assetId, "v1")).val instanceof UnknownTagError);
    assert.deepEqual(await harness.names(), []);
  });
});

describe("AssetTags — summarize", () => {
  test("the kind describes the change between two tagged contents", async() => {
    await using harness = await tagHarness();
    const { assetId, tags, sync } = harness;
    await harness.increment();
    await harness.tag("v1");
    await harness.increment(2);
    await harness.tag("v2");

    assert.strictEqual((await tags.summarize(assetId, "v1", "v2")).unwrap(), "1 to 3");
    assert.ok((await tags.summarize(assetId, "v1", "v3")).val instanceof UnknownTagError);
    assert.ok((await tags.summarize(assetId, "v0", "v2")).val instanceof UnknownTagError);

    const handler = sync.kinds.get("counter");
    handler.summarizeChange = () => {
      throw new Error("no summary");
    };
    assert.strictEqual(
      ((await tags.summarize(assetId, "v1", "v2")).val as Error).message,
      "no summary"
    );
    delete handler.summarizeChange;
    assert.strictEqual((await tags.summarize(assetId, "v1", "v2")).unwrap(), null);
  });
});

describe("AssetTags — backups", () => {
  test("a tag and a restore point back up the content they name", async() => {
    await using harness = await tagHarness();
    await harness.increment();
    await harness.tag("v1", "First pass");
    await harness.increment(2);

    const { restorePoint } = (await harness.restore("v1")).unwrap();

    const backups = await readBackups(harness.sync.source);
    assert.strictEqual(backups.length, 2);
    assert.partialDeepStrictEqual(
      backups,
      [
        {
          path: "a.counter",
          reason: "tag",
          tag: { name: "v1", message: "First pass" },
          hash: sha256Hex(bytes("1"))
        },
        {
          path: "a.counter",
          reason: "tag",
          tag: {
            name: restorePoint?.name,
            message: "Before restoring \"v1\""
          },
          hash: sha256Hex(bytes("3"))
        }
      ]
    );
    assert.strictEqual(
      await readObject(harness.sync.source, sha256Hex(bytes("3"))),
      "3"
    );
  });

  test("a tag stands when its backup fails", async() => {
    const { logger, records } = recordingLogger();
    await using harness = await tagHarness({ logger });
    using _failing = failObjectWrites(harness.sync.source);

    assert.ok((await harness.tag("v1")).ok);
    assert.deepEqual(await harness.names(), ["v1"]);
    assert.deepEqual(
      records.map(({ level, message }) => `${level} ${message}`),
      ["warn tag content not backed up"]
    );
  });
});
