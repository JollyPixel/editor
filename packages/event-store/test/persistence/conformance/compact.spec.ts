// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { CompactOptions, CompactReport } from "#src/index.ts";
import {
  append,
  backends,
  CHECKPOINTS,
  seed,
  tag
} from "../../helpers/backends.ts";

interface CompactCase {
  title: string;
  options: CompactOptions;
  report: CompactReport;
  survivors: number[];
}

// CONSTANTS
const kCases: CompactCase[] = [
  {
    title: "removes what each asset's own checkpoint supersedes",
    options: { checkpointEventTypes: CHECKPOINTS },
    report: { removed: 3, assets: 2 },
    survivors: [3, 4, 6, 7]
  },
  {
    title: "compacts only the given asset",
    options: { checkpointEventTypes: CHECKPOINTS, assetId: "a1" },
    report: { removed: 2, assets: 1 },
    survivors: [3, 4, 5, 6, 7]
  },
  {
    title: "keeps the positions it is given, in their own asset only",
    options: {
      checkpointEventTypes: CHECKPOINTS,
      keep: [{ assetId: "a1", eventVersion: 1 }]
    },
    report: { removed: 2, assets: 2 },
    survivors: [1, 3, 4, 6, 7]
  },
  {
    title: "removes nothing when no checkpoint type is given",
    options: { checkpointEventTypes: [] },
    report: { removed: 0, assets: 0 },
    survivors: [1, 2, 3, 4, 5, 6, 7]
  }
];

for (const backend of backends) {
  describe(`${backend.name} — compact`, () => {
    for (const { title, options, report, survivors } of kCases) {
      test(title, async() => {
        await using store = await backend.create();
        await seed(
          store,
          ["a1", "asset.created"],
          ["a1", "stroke"],
          ["a1", "asset.updated"],
          ["a1", "stroke"],
          ["a2", "asset.created"],
          ["a2", "asset.updated"],
          ["a3", "stroke"]
        );
        const before = await store.reader.listAll();

        assert.deepEqual(await store.compact(options), report);
        assert.deepEqual(
          await store.reader.listAll(),
          before.filter((event) => survivors.includes(event.eventId))
        );
        assert.deepEqual(await store.compact(options), { ...report, removed: 0 });
        assert.strictEqual((await append(store, "a1")).eventVersion, 5);
      });
    }

    test("keeps an event until its last tag is deleted, while checkpoint reads skip it", async() => {
      await using store = await backend.create();
      const options = { checkpointEventTypes: CHECKPOINTS };
      await seed(store, ["a1", "asset.created"], ["a1", "stroke"], ["a1", "asset.updated"]);
      await tag(store, "a1", "v1");
      await tag(store, "a1", "first");

      assert.strictEqual((await store.compact(options)).removed, 1);
      assert.deepEqual(
        (await store.reader.listFromCheckpoints(options)).map((event) => event.eventVersion),
        [3]
      );
      await store.tags.delete("a1", "v1");
      assert.strictEqual((await store.compact(options)).removed, 0);
      await store.tags.delete("a1", "first");
      assert.strictEqual((await store.compact(options)).removed, 1);
      assert.deepEqual(
        (await store.reader.list("a1")).map((event) => event.eventVersion),
        [3]
      );
    });
  });
}
