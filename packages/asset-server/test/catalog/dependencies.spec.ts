// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_UPDATED,
  type CatalogProjection
} from "#src/index.ts";
import {
  ACTOR,
  syncHarness,
  type SyncHarness
} from "../helpers/backend.ts";
import { bytes } from "../helpers/bytes.ts";
import { sha256Hex } from "../helpers/hash.ts";
import {
  LINK_TARGETS_SET,
  linkContent,
  linkHandler,
  linkReference
} from "../helpers/kinds.ts";
import { assetProject } from "../helpers/project.ts";

async function writtenEdges(
  harness: SyncHarness,
  assetId: string
): Promise<unknown> {
  const write = (await harness.eventStore.reader.list(assetId))
    .findLast(({ eventType }) => eventType === ASSET_CREATED || eventType === ASSET_UPDATED);

  return (write?.eventData as { dependencies?: unknown; } | undefined)?.dependencies;
}

async function legacyCreated(
  eventStore: EventStore.EventStore,
  kind: string,
  path: string,
  content: string
): Promise<void> {
  const data = bytes(content);
  (await eventStore.writer.append({
    assetType: kind,
    assetId: "old",
    eventType: ASSET_CREATED,
    eventData: {
      path,
      kind,
      hash: sha256Hex(data),
      size: data.byteLength,
      content: { type: "inline", data }
    },
    actor: ACTOR
  })).unwrap();
}

function unindexedIds(
  projection: CatalogProjection
): string[] {
  return Array.from(projection.unindexed(), ({ id }) => id.value);
}

describe("dependency edges on lifecycle events", () => {
  test("create and update record the handler's edges", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const { assetId } = await harness.create("map.link", "a,b");
    assert.deepEqual(await writtenEdges(harness, assetId), ["a", "b"].map(linkReference));

    await harness.update(assetId, "c");
    assert.deepEqual(await writtenEdges(harness, assetId), [linkReference("c")]);
  });

  test("explicit edges win, deduplicated and without self references", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const { assetId } = await harness.create("map.link", "");

    await harness.writer.update({
      assetId,
      data: linkContent("ignored"),
      dependencies: ["x", assetId, "x"].map(linkReference),
      actor: ACTOR
    });

    assert.deepEqual(await writtenEdges(harness, assetId), [linkReference("x")]);
  });

  test("kinds without edges and unreadable content record none", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const binary = await harness.create("a.png", "png");
    const broken = await harness.create("broken.link", "!");

    assert.deepEqual(await writtenEdges(harness, binary.assetId), []);
    assert.deepEqual(await writtenEdges(harness, broken.assetId), []);
  });

  test("reconcile records edges from disk content", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });

    for (const targets of [["a"], ["b", "c"]]) {
      await harness.source.write("outside.link", linkContent(...targets));
      (await harness.reconciler.reconcile()).unwrap();

      const assetId = harness.assetIndex.byPath("outside.link")?.id ?? "";
      assert.deepEqual(await writtenEdges(harness, assetId), targets.map(linkReference));
    }
  });

  test("snapshots record edges from the live state", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const { assetId } = await harness.create("map.link", "a");
    await harness.projector.flush();
    await harness.states.acquire(assetId, "link");

    await harness.append(assetId, "link", LINK_TARGETS_SET, { action: "set", targets: ["b"] });
    await harness.scheduler.flush(assetId);

    assert.deepEqual(await writtenEdges(harness, assetId), [linkReference("b")]);
  });
});

describe("createAssetBackend — dependency backfill", () => {
  test("rewrites assets whose newest write has no edges, once", async() => {
    const source = new MemoryAssetSource([["old.link", linkContent("tex")]]);
    const eventStore = EventStore.persistence.memory();
    await legacyCreated(eventStore, "link", "old.link", "tex");

    const counts: number[] = [];
    for (let start = 0; start < 2; start++) {
      await using project = await assetProject({ source, eventStore });
      const { catalog } = project.backend;

      assert.deepEqual(catalog.dependencies.listDependencies("old"), [linkReference("tex")]);
      assert.deepEqual(unindexedIds(catalog), []);
      counts.push((await eventStore.reader.list("old")).length);
    }
    assert.deepEqual(counts, [2, 2]);
  });

  test("leaves kinds without edges alone", async() => {
    const source = new MemoryAssetSource([["a.png", bytes("png")]]);
    const eventStore = EventStore.persistence.memory();
    await legacyCreated(eventStore, "binary", "a.png", "png");
    await using project = await assetProject({ source, eventStore });

    assert.strictEqual((await eventStore.reader.list("old")).length, 1);
    assert.deepEqual(unindexedIds(project.backend.catalog), ["old"]);
  });
});
