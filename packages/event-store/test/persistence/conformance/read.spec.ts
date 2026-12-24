// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { Event, EventReader } from "#src/index.ts";
import {
  append,
  backends,
  CHECKPOINTS,
  seed
} from "../../helpers/backends.ts";

type Read = (
  reader: EventReader
) => Promise<Event[]>;

// CONSTANTS
const kReads: [label: string, read: Read, eventIds: number[]][] = [
  ["list: one asset", (reader) => reader.list("a1"), [1, 3, 4, 6]],
  ["list: after a version", (reader) => reader.list("a1", 1), [3, 4, 6]],
  ["list: unknown asset", (reader) => reader.list("missing"), []],
  ["listAll", (reader) => reader.listAll(), [1, 2, 3, 4, 5, 6, 7]],
  ["listAll: after an event", (reader) => reader.listAll({ fromEventId: 5 }), [6, 7]],
  ["listAll: before an event", (reader) => reader.listAll({ beforeEventId: 3 }), [1, 2]],
  ["listAll: prefix", (reader) => reader.listAll({ eventTypePrefix: "asset." }), [1, 2, 4]],
  ["listAll: literal *", (reader) => reader.listAll({ eventTypePrefix: "a*." }), [5]],
  ["listAll: literal ?", (reader) => reader.listAll({ eventTypePrefix: "asset?" }), []],
  ["listAll: literal []", (reader) => reader.listAll({ eventTypePrefix: "[a]sset" }), []],
  ["listAll: limit", (reader) => reader.listAll({ limit: 2 }), [1, 2]],
  ["listAll: no room", (reader) => reader.listAll({ limit: 0 }), []],
  ["listAll: newest first", (reader) => reader.listAll({ newestFirst: true, limit: 2 }), [7, 6]],
  [
    "listAll: every option",
    (reader) => reader.listAll({
      fromEventId: 1,
      beforeEventId: 7,
      eventTypePrefix: "asset.",
      newestFirst: true,
      limit: 1
    }),
    [4]
  ],
  [
    "checkpoints: each asset from its own newest, or whole without one",
    (reader) => reader.listFromCheckpoints({ checkpointEventTypes: CHECKPOINTS }),
    [2, 4, 5, 6, 7]
  ],
  [
    "checkpoints: no type",
    (reader) => reader.listFromCheckpoints({ checkpointEventTypes: [] }),
    [1, 2, 3, 4, 5, 6, 7]
  ],
  [
    "checkpoints: a prefix does not move the checkpoint",
    (reader) => reader.listFromCheckpoints({
      checkpointEventTypes: ["stroke"],
      eventTypePrefix: "asset."
    }),
    [2]
  ],
  [
    "checkpoints: literal *",
    (reader) => reader.listFromCheckpoints({ checkpointEventTypes: [], eventTypePrefix: "a*." }),
    [5]
  ],
  [
    "checkpoints: one asset",
    (reader) => reader.listFromCheckpoints({ checkpointEventTypes: CHECKPOINTS, assetId: "a1" }),
    [4, 6]
  ],
  [
    "checkpoints: one asset, no type",
    (reader) => reader.listFromCheckpoints({ checkpointEventTypes: [], assetId: "a1" }),
    [1, 3, 4, 6]
  ],
  [
    "checkpoints: one asset ignores the checkpoint of another",
    (reader) => reader.listFromCheckpoints({
      checkpointEventTypes: ["asset.updated"],
      assetId: "a2"
    }),
    [2, 5]
  ],
  [
    "checkpoints: unknown asset",
    (reader) => reader.listFromCheckpoints({
      checkpointEventTypes: CHECKPOINTS,
      assetId: "missing"
    }),
    []
  ]
];

for (const backend of backends) {
  describe(`${backend.name} — read`, () => {
    test("lists the events each filter selects, and none from an empty log", async() => {
      await using store = await backend.create();
      await using empty = await backend.create();
      await seed(
        store,
        ["a1", "asset.created"],
        ["a2", "asset.created"],
        ["a1", "stroke"],
        ["a1", "asset.updated"],
        ["a2", "a*.created"],
        ["a1", "stroke"],
        ["a3", "stroke"]
      );

      for (const [label, read, eventIds] of kReads) {
        assert.deepEqual((await read(store.reader)).map((event) => event.eventId), eventIds, label);
        assert.deepEqual(await read(empty.reader), [], `${label}, empty log`);
      }
    });

    test("get returns the event at a version, undefined when the log does not hold it", async() => {
      await using store = await backend.create();
      await append(store, "a1", { x: 1 });
      const second = await append(store, "a1", { x: 2 });
      await append(store, "a2", { x: 3 });

      assert.deepEqual(await store.reader.get("a1", 2), second);
      assert.strictEqual(await store.reader.get("a1", 3), undefined);
      assert.strictEqual(await store.reader.get("missing", 1), undefined);
    });

    test("hands back copies, so mutating a result cannot reach the log", async() => {
      await using store = await backend.create();
      const { reader } = store;
      const appended = await append(store, "a1", { value: 1 });
      const original = structuredClone(appended);
      const reads = [
        async() => appended,
        () => reader.get("a1", 1),
        async() => (await reader.list("a1"))[0],
        async() => (await reader.listAll())[0],
        async() => (await reader.listFromCheckpoints({ checkpointEventTypes: [] }))[0]
      ];

      for (const [index, read] of reads.entries()) {
        Object.assign((await read())?.eventData as object, { value: 999 });
        assert.deepEqual(await reader.get("a1", 1), original, `read ${index}`);
      }
    });

    test("iterateAll reads every event within the bounds, past one page", async() => {
      await using store = await backend.create();
      const eventIds: number[] = [];
      for (let index = 0; index < 450; index++) {
        eventIds.push((await append(store, "a1")).eventId);
      }

      const oldestFirst: number[] = [];
      for await (const event of store.reader.iterateAll({ fromEventId: 10 })) {
        oldestFirst.push(event.eventId);
      }
      const newestFirst: number[] = [];
      for await (const event of store.reader.iterateAll({ newestFirst: true, beforeEventId: 441 })) {
        newestFirst.push(event.eventId);
      }

      assert.deepEqual(oldestFirst, eventIds.slice(10));
      assert.deepEqual(newestFirst, eventIds.slice(0, 440).reverse());
    });
  });
}
