// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CATALOG_CHANGED,
  CATALOG_FOLDERS,
  type CatalogChange,
  type CatalogMessage
} from "#src/index.ts";
import { CatalogOutbox } from "#src/catalog/room/CatalogOutbox.ts";

function deleted(
  assetId: string
): CatalogChange {
  return {
    eventType: "asset.deleted",
    assetId,
    record: null
  };
}

function changed(
  ...assetIds: string[]
): CatalogMessage {
  return {
    type: CATALOG_CHANGED,
    changes: assetIds.map(deleted)
  };
}

function recordingOutbox() {
  const sent: CatalogMessage[] = [];

  return {
    outbox: new CatalogOutbox((message) => sent.push(message)),
    sent
  };
}

describe("CatalogOutbox", () => {
  test("sends each change and folder list at once when nothing holds it", () => {
    const { outbox, sent } = recordingOutbox();

    outbox.pushChange(deleted("a1"));
    outbox.pushFolders(["maps"]);

    assert.deepEqual(sent, [changed("a1"), { type: CATALOG_FOLDERS, folders: ["maps"] }]);
  });

  test("holds back a task's messages, then sends the latest folders and every change", async() => {
    const { outbox, sent } = recordingOutbox();

    const result = await outbox.hold(async() => {
      outbox.pushChange(deleted("a1"));
      outbox.pushFolders(["maps"]);
      outbox.pushChange(deleted("a2"));
      outbox.pushFolders(["maps", "textures"]);
      assert.deepEqual(sent, []);

      return "done";
    });

    assert.strictEqual(result, "done");
    assert.deepEqual(sent, [
      { type: CATALOG_FOLDERS, folders: ["maps", "textures"] },
      changed("a1", "a2")
    ]);
  });

  test("keeps holding until the last of overlapping tasks settles", async() => {
    const { outbox, sent } = recordingOutbox();
    const first = Promise.withResolvers<void>();

    const held = outbox.hold(() => first.promise);
    await outbox.hold(async() => outbox.pushChange(deleted("a1")));
    assert.deepEqual(sent, []);

    first.resolve();
    await held;
    assert.deepEqual(sent, [changed("a1")]);
  });

  test("an explicit flush, then a failing task, send what is held so far", async() => {
    const { outbox, sent } = recordingOutbox();

    await assert.rejects(outbox.hold(async() => {
      outbox.pushChange(deleted("a1"));
      outbox.flush();
      outbox.pushChange(deleted("a2"));
      throw new Error("boom");
    }), /boom/);

    assert.deepEqual(sent, [changed("a1"), changed("a2")]);
  });
});
