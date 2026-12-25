// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CATALOG_RESTORE,
  CATALOG_TAG,
  CATALOG_UNTAG,
  InvalidTagNameError
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import type { EditorTags } from "#src/session/EditorTags.ts";
import {
  TAGGED_ASSET_ID,
  assetTag,
  fakeTags
} from "../helpers/session/catalog.ts";

function names(
  tags: Iterable<{ name: string; }>
): string[] {
  return Array.from(tags, ({ name }) => name);
}

describe("EditorTags", () => {
  test("loads named tags and restore points apart, newest first, without history points", async(t) => {
    const { catalog, tags } = fakeTags();
    catalog.stored = [
      assetTag("v1", 2),
      assetTag("restore/5", 5),
      assetTag("history/6", 6),
      assetTag("v2", 7)
    ];
    const request = t.mock.method(catalog, "tags");
    request.mock.mockImplementationOnce(() => Promise.reject(new Error("offline")));

    await assert.rejects(tags.load(), /offline/);
    await tags.load();
    await tags.load();

    assert.equal(request.mock.callCount(), 2);
    assert.deepEqual(names(tags), ["v2", "v1"]);
    assert.deepEqual(names(tags.restorePoints()), ["restore/5"]);
  });

  test("follows the tag changes of its own asset until disposed", () => {
    const { catalog, tags } = fakeTags();
    let changes = 0;
    tags.on("change", () => changes++);

    catalog.emit("tags-changed", "cave", [assetTag("v1", 2)]);
    catalog.emit("tags-changed", TAGGED_ASSET_ID, [assetTag("v3", 4)]);
    tags.dispose();
    catalog.emit("tags-changed", TAGGED_ASSET_ID, []);

    assert.equal(changes, 1);
    assert.deepEqual(names(tags), ["v3"]);
  });

  test("creates the requested tag once its name is valid", async() => {
    for (const [newTag, expected] of [
      [{ name: "v1", message: "" }, [`tag ${TAGGED_ASSET_ID} v1 -`]],
      [{ name: "v1", message: "lit" }, [`tag ${TAGGED_ASSET_ID} v1 lit`]],
      [null, []]
    ] as const) {
      const { catalog, tags } = fakeTags({ newTag });
      await tags.create();

      assert.deepEqual(catalog.calls, expected);
    }

    const { catalog, tags } = fakeTags({
      newTag: {
        name: "restore/1",
        message: ""
      }
    });
    await assert.rejects(tags.create(), InvalidTagNameError);
    assert.deepEqual(catalog.calls, []);
  });

  test("restores or deletes only once confirmed, warning about unsaved changes", async() => {
    const { catalog, browser, tags } = fakeTags({
      confirm: false,
      unsaved: true
    });

    assert.equal(await tags.restore("v1"), null);
    assert.equal(await tags.delete("v1"), false);
    assert.match(browser.confirmed[0], /not saved yet are lost/);
    assert.deepEqual(catalog.calls, []);
  });

  test("viewing navigates, and losing the viewed tag goes back to the current version", async() => {
    for (const [viewing, run, call, navigations] of [
      [null, (tags) => tags.view(null), [], []],
      [null, (tags) => tags.view("restore/5"), [], ["restore/5"]],
      ["v1", (tags) => tags.restore("v2"), ["restore v2"], [null]],
      [null, (tags) => tags.restore("v2"), ["restore v2"], []],
      ["v1", (tags) => tags.delete("v2"), ["untag v2"], []],
      ["v1", (tags) => tags.delete("v1"), ["untag v1"], [null]]
    ] satisfies [string | null, (tags: EditorTags) => Promise<unknown>, string[], unknown[]][]) {
      const { catalog, navigator, tags } = fakeTags({ viewing });

      await run(tags);

      assert.deepEqual(catalog.calls.map((line) => line.replace(`${TAGGED_ASSET_ID} `, "")), call);
      assert.deepEqual(
        navigator.navigations,
        navigations.map((tag) => {
          return { target: TAGGED_ASSET_ID, tag };
        })
      );
    }
  });

  test("a role without the tag rights asks nothing and changes no tag", async() => {
    const { catalog, browser, tags } = fakeTags({
      newTag: {
        name: "v1",
        message: ""
      }
    });
    let changes = 0;
    tags.on("change", () => changes++);

    catalog.refuse(CATALOG_TAG, CATALOG_UNTAG, CATALOG_RESTORE);

    assert.equal(await tags.create(), null);
    assert.equal(await tags.restore("v1"), null);
    assert.equal(await tags.delete("v1"), false);
    assert.equal(changes, 1);
    assert.deepEqual(browser.confirmed, []);
    assert.deepEqual(catalog.calls, []);
  });
});
