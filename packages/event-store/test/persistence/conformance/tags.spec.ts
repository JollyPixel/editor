// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  EventTagConflictError,
  UnknownEventError,
  type EventTagInput
} from "#src/index.ts";
import {
  backends,
  seed,
  tag,
  tagInput,
  USER_ACTOR
} from "../../helpers/backends.ts";

for (const backend of backends) {
  describe(`${backend.name} — tags`, () => {
    test("create returns the tag that get and list hand back as copies", async() => {
      await using store = await backend.create();
      await seed(store, ["a1", "asset.created"]);
      const input = { ...tagInput("a1", "v1"), message: "First pass" };

      const created = (await store.tags.create(input)).unwrap();
      const expected = {
        ...input,
        actor: { ...USER_ACTOR },
        createdAt: new Date(created.createdAt).toISOString()
      };

      const reads = [
        async() => created,
        () => store.tags.get("a1", "v1"),
        async() => (await store.tags.list("a1"))[0]
      ];
      for (const read of reads) {
        const found = await read();
        assert.deepEqual(found, expected, String(read));
        Object.assign(found.actor, { id: "mallory" });
      }
      assert.deepEqual(await store.tags.list(), [expected]);
    });

    test("lists tags in creation order, names being unique per asset only", async() => {
      await using store = await backend.create();
      await seed(store, ["a1", "asset.created"], ["a2", "asset.created"]);

      const first = await tag(store, "a1", "b");
      const other = await tag(store, "a2", "b");
      const second = await tag(store, "a1", "a");

      assert.strictEqual("message" in first, false);
      assert.deepEqual(await store.tags.list(), [first, other, second]);
      assert.deepEqual(await store.tags.list("a1"), [first, second]);
    });

    test("create refuses a taken or empty name and a version the log does not hold", async() => {
      await using store = await backend.create();
      await seed(store, ["a1", "asset.created"], ["a1", "asset.updated"], ["a1", "stroke"]);
      await store.compact({ checkpointEventTypes: ["asset.updated"] });
      const created = await tag(store, "a1", "v1", 2);
      const refusals: [input: EventTagInput, error: Function, fields: object][] = [
        [tagInput("a1", "v1", 3), EventTagConflictError, { assetId: "a1", tagName: "v1" }],
        [tagInput("a1", "", 2), TypeError, {}],
        [tagInput("a1", "compacted", 1), UnknownEventError, { assetId: "a1", eventVersion: 1 }],
        [tagInput("a1", "ahead", 4), UnknownEventError, { assetId: "a1", eventVersion: 4 }],
        [tagInput("missing", "v1", 2), UnknownEventError, { assetId: "missing", eventVersion: 2 }]
      ];

      for (const [input, error, fields] of refusals) {
        const { val } = await store.tags.create(input);
        assert.ok(val instanceof error, `${input.assetId} "${input.name}"`);
        assert.partialDeepStrictEqual({ ...val }, fields);
      }
      assert.deepEqual(await store.tags.list(), [created]);
    });

    test("delete removes the tag once, and leaves its event", async() => {
      await using store = await backend.create();
      await seed(store, ["a1", "asset.created"], ["a2", "asset.created"]);
      await tag(store, "a1", "v1");
      const other = await tag(store, "a2", "v1");

      assert.strictEqual(await store.tags.delete("a1", "v1"), true);
      assert.strictEqual(await store.tags.delete("a1", "v1"), false);
      assert.strictEqual(await store.tags.get("a1", "v1"), undefined);
      assert.deepEqual(await store.tags.list(), [other]);
      assert.strictEqual((await store.reader.list("a1")).length, 1);
    });
  });
}
