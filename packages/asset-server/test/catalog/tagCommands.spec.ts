// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { once } from "@openally/emitt";

// Import Internal Dependencies
import {
  CATALOG_RESTORE,
  CATALOG_ROOM,
  CATALOG_TAG
} from "#src/index.ts";
import { CatalogRejectedError } from "#src/client/index.ts";
import { assetProject } from "../helpers/project.ts";

// CONSTANTS
const kPath = "notes/todo.txt";

function names(
  tags: Iterable<{ name: string; }>
): string[] {
  return Array.from(tags, ({ name }) => name);
}

describe("catalog tag commands over loopback", () => {
  test("tag, restore and untag round trip, each reaching every member", async() => {
    await using project = await assetProject();
    const { assetId } = await project.create(kPath, "first");
    const catalog = await project.connect();
    const member = await project.connect();

    const tagged = once(member, "tags-changed");
    const tag = await catalog.tag(assetId, "draft", "First pass");
    assert.strictEqual(tag.message, "First pass");
    assert.deepEqual(await tagged, [assetId, [tag]]);

    await project.update(assetId, "second");
    const restored = once(member, "tags-changed");
    const report = await catalog.restore(assetId, "draft");
    const restorePoint = report.restorePoint?.name ?? "";
    assert.strictEqual(report.restored, true);
    assert.deepEqual(report.missing, []);
    assert.match(restorePoint, /^restore\/\d+$/);
    assert.strictEqual(await project.read(kPath), "first");
    assert.deepEqual(names((await restored)[1]), ["draft", restorePoint]);

    const untagged = once(member, "tags-changed");
    await catalog.untag(assetId, "draft");
    assert.deepEqual(names((await untagged)[1]), [restorePoint]);
    assert.deepEqual(names(await catalog.tags(assetId)), [restorePoint]);
  });

  test("unknown tags and assets are rejected with the reason", async() => {
    await using project = await assetProject();
    const { assetId } = await project.create(kPath, "first");
    const catalog = await project.connect();

    await assert.rejects(catalog.untag(assetId, "missing"), /no tag named "missing"/);
    await assert.rejects(catalog.restore(assetId, "missing"), /no tag named "missing"/);
    await assert.rejects(catalog.tag("no-such-asset", "draft"), /no-such-asset/);
  });

  test("a role without the restore right leaves the content alone and lists the tags", async() => {
    await using project = await assetProject();
    const { assetId } = await project.create(kPath, "first");
    const catalog = await project.connect({
      rights: {
        default: {
          [`${CATALOG_ROOM}.$join`]: "write",
          [`${CATALOG_ROOM}.${CATALOG_TAG}`]: "write",
          [`${CATALOG_ROOM}.${CATALOG_RESTORE}`]: "read",
          "*": "read"
        }
      }
    });
    await catalog.tag(assetId, "draft");
    await project.update(assetId, "second");
    await project.backend.flush();

    await assert.rejects(catalog.restore(assetId, "draft"), CatalogRejectedError);
    assert.deepEqual(names(await catalog.tags(assetId)), ["draft"]);
    assert.strictEqual(await project.read(kPath), "second");
  });
});
