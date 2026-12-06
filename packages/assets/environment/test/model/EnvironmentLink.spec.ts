// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  EnvironmentDocument,
  EnvironmentLink
} from "#src/index.ts";

function createLink() {
  const followed: Array<string | null> = [];
  const stopped: string[] = [];
  const documents = new Map<string, EnvironmentDocument>();
  const released: string[] = [];
  const link = new EnvironmentLink(
    (assetId) => {
      const document = documents.get(assetId);

      return document === undefined ? null : {
        document,
        release: () => released.push(assetId)
      };
    },
    (lease) => {
      const assetId = lease === null ? null : link.assetId;
      followed.push(assetId);

      return assetId === null ? null : () => stopped.push(assetId);
    }
  );

  return { link, followed, stopped, documents, released };
}

describe("EnvironmentLink", () => {
  test("follows no environment without an asset or for one that does not open", () => {
    const { link, followed } = createLink();

    link.link(null);
    link.link("gone");

    assert.deepEqual(followed, [null, null]);
    assert.equal(link.assetId, null);
  });

  test("opens an environment again once it can, after a failed open of the same id", () => {
    const { link, followed, documents } = createLink();

    link.link("late");
    documents.set("late", new EnvironmentDocument());
    link.link("late");

    assert.equal(link.assetId, "late");
    assert.deepEqual(followed, [null, "late"]);
  });

  test("follows an id once and stops following it when relinked or cleared", () => {
    const { link, followed, stopped, documents, released } = createLink();
    documents.set("dusk", new EnvironmentDocument());
    documents.set("noon", new EnvironmentDocument());

    link.link("dusk");
    link.link("dusk");
    link.link("noon");
    assert.deepEqual(followed, ["dusk", "noon"]);
    assert.deepEqual(stopped, ["dusk"]);
    assert.deepEqual(released, ["dusk"]);

    link.link(null);
    link.dispose();

    assert.deepEqual(followed, ["dusk", "noon", null]);
    assert.deepEqual(stopped, ["dusk", "noon"]);
    assert.deepEqual(released, ["dusk", "noon"]);
  });
});
