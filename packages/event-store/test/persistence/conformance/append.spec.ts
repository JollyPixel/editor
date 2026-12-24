// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  EventVersionConflictError,
  type Actor,
  type AppendInput
} from "#src/index.ts";
import {
  append,
  appendInput,
  backends,
  USER_ACTOR
} from "../../helpers/backends.ts";

for (const backend of backends) {
  describe(`${backend.name} — append`, () => {
    test("numbers and notifies appends issued together in call order, versions per asset", async() => {
      await using store = await backend.create();
      const notified: number[] = [];
      store.subscribe((event) => notified.push(event.eventId));

      const appended = await Promise.all(
        ["a1", "a1", "a2", "a1"].map((assetId, index) => append(store, assetId, { index }))
      );

      assert.deepEqual(
        appended.map((event) => [event.eventId, event.assetId, event.eventVersion, event.eventData]),
        [
          [1, "a1", 1, { index: 0 }],
          [2, "a1", 2, { index: 1 }],
          [3, "a2", 1, { index: 2 }],
          [4, "a1", 3, { index: 3 }]
        ]
      );
      assert.deepEqual(notified, [1, 2, 3, 4]);
      assert.deepEqual(await store.reader.listAll(), appended);
    });

    test("stores a JSON copy of eventData, with its Uint8Array values as bytes", async() => {
      await using store = await backend.create();
      const pixels = new Uint8Array([0, 1, 254, 255]);
      const nested = { value: 1 };
      const cases: [eventData: unknown, stored: unknown][] = [
        [
          { when: new Date(0), missing: undefined, nested },
          { when: "1970-01-01T00:00:00.000Z", nested: { value: 1 } }
        ],
        [
          { pixels, tiles: [{ heights: pixels.subarray(1, 3) }] },
          { pixels: new Uint8Array([0, 1, 254, 255]), tiles: [{ heights: new Uint8Array([1, 254]) }] }
        ],
        ["$bytes", "$bytes"]
      ];

      const appended = await Promise.all(
        cases.map(([eventData]) => append(store, "a1", eventData))
      );
      nested.value = 999;
      pixels.fill(9);

      const stored = cases.map(([, expected]) => expected);
      assert.deepEqual(appended.map((event) => event.eventData), stored);
      assert.deepEqual((await store.reader.list("a1")).map((event) => event.eventData), stored);
    });

    test("serves the envelope back with a user or a system actor", async() => {
      await using store = await backend.create();
      const actors: Actor[] = [USER_ACTOR, { type: "system", source: "fs-watcher" }];

      for (const [index, actor] of actors.entries()) {
        const event = (await store.writer.append({ ...appendInput("a1"), actor })).unwrap();

        assert.deepEqual(event, {
          ...appendInput("a1"),
          eventId: index + 1,
          eventVersion: index + 1,
          actor,
          createdAt: new Date(event.createdAt).toISOString()
        });
        assert.deepEqual(await store.reader.get("a1", index + 1), event);
      }
    });

    test("rejects what JSON cannot hold, burning neither an eventId nor a version", async() => {
      await using store = await backend.create();
      const refusals: [input: AppendInput, message: RegExp][] = [
        [appendInput("a1", { nested: { $bytes: "AAEC" } }), /reserved key "\$bytes"/],
        [appendInput("a1", 1n), /BigInt/],
        [appendInput("a1", Symbol("unserializable")), /eventData must be JSON-serializable/],
        [{ ...appendInput("a1"), eventData: undefined }, /eventData must be JSON-serializable/],
        [
          {
            ...appendInput("a1"),
            actor: Object.assign({ avatar: new Uint8Array(1) }, USER_ACTOR)
          },
          /actor must not hold a Uint8Array/
        ]
      ];

      for (const [input, message] of refusals) {
        const { val: error } = await store.writer.append(input);

        assert.ok(error instanceof TypeError, String(message));
        assert.match(error.message, message);
      }
      const event = await append(store, "a1");

      assert.deepEqual([event.eventId, event.eventVersion], [1, 1]);
      assert.deepEqual(await store.reader.listAll(), [event]);
    });

    test("appends at the expected version only", async() => {
      await using store = await backend.create();

      for (const expectedVersion of [0, 1]) {
        const result = await store.writer.append({ ...appendInput("a1"), expectedVersion });
        assert.strictEqual(result.unwrap().eventVersion, expectedVersion + 1);
      }
      const { val: error } = await store.writer.append({ ...appendInput("a1"), expectedVersion: 1 });

      assert.ok(error instanceof EventVersionConflictError);
      assert.deepEqual(
        [error.assetId, error.expectedVersion, error.actualVersion],
        ["a1", 1, 2]
      );
      assert.strictEqual((await append(store, "a1")).eventVersion, 3);
    });
  });
}
