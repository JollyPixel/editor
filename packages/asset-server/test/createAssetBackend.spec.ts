// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import {
  MemoryAssetSource,
  type AssetEntryType,
  type AssetWatchOptions
} from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { createAssetBackend } from "#src/index.ts";
import { ACTOR } from "./helpers/backend.ts";
import { bytes } from "./helpers/bytes.ts";
import { recordingLogger } from "./helpers/logger.ts";
import { assetProject } from "./helpers/project.ts";
import { waitFor } from "./helpers/waitFor.ts";

type ChangeListener = (path: string, type: AssetEntryType) => void;

class WatchedSource extends MemoryAssetSource {
  #listener: ChangeListener | null = null;

  watch(
    onChange: ChangeListener,
    options: AssetWatchOptions = {}
  ): () => void {
    this.#listener = onChange;
    options.onReady?.();

    return () => {
      this.#listener = null;
    };
  }

  notify(
    path: string,
    type: AssetEntryType
  ): void {
    this.#listener?.(path, type);
  }
}

function countSubscriptions(
  t: TestContext,
  eventStore: EventStore.EventStore
): () => number {
  let active = 0;
  for (const method of ["subscribe", "subscribeRejections"] as const) {
    const original = eventStore[method].bind(eventStore) as (...args: unknown[]) => () => void;
    t.mock.method(eventStore, method, (...args: unknown[]) => {
      const unsubscribe = original(...args);
      active++;

      return () => {
        active--;
        unsubscribe();
      };
    });
  }

  return () => active;
}

describe("createAssetBackend — source changes", () => {
  test("a watched folder refreshes the folders, a watched file reconciles", async() => {
    const source = new WatchedSource();
    await using project = await assetProject({ source, reconcile: { debounce: 1 } });
    const { catalog, folders } = project.backend;

    await source.write("textures/a.png", bytes("a"));
    await source.createFolder("maps");
    source.notify("maps", "folder");
    await waitFor(() => folders.toJSON().includes("maps"));
    assert.strictEqual(catalog.size, 0);

    source.notify("textures/a.png", "file");
    await waitFor(() => catalog.size === 1);
    assert.deepEqual(folders.toJSON(), ["maps", "textures"]);
  });

  test("reconcile records external changes and refreshes the folders", async() => {
    await using project = await assetProject();

    await project.source.write("maps/a.png", bytes("a"));
    const report = (await project.backend.reconcile()).unwrap();

    assert.strictEqual(report.created, 1);
    assert.strictEqual(project.backend.catalog.size, 1);
    assert.deepEqual(project.backend.folders.toJSON(), ["maps"]);
  });
});

describe("createAssetBackend — event log", () => {
  test("an open asset follows a replaced snapshot policy", async() => {
    await using project = await assetProject({ snapshot: { delay: 60_000, maxDelay: 60_000 } });
    const map = await project.link("map.link");
    await project.backend.flush();

    project.backend.replaceSnapshotPolicy({ delay: 10, maxDelay: 10 });
    await project.editLive(map, "grass");

    const { dependencies } = project.backend.catalog;
    await waitFor(() => dependencies.listDependencies(map).length === 1);
  });

  test("a new event log ignores the checkpoints of the previous one", async() => {
    const source = new MemoryAssetSource();
    {
      await using first = await assetProject({ source });
      await first.create("a.png", "first", "a1");
      for (const revision of ["two", "three", "four"]) {
        await first.update("a1", revision);
      }
      await first.remove("a1");
    }

    await using second = await assetProject({ source });
    await second.create("a.png", "again", "a1");
    await second.backend.flush();

    assert.strictEqual(await second.read("a.png"), "again");
  });

  test("leaves a failed conditional append to the appender", async() => {
    const { logger, records } = recordingLogger();
    await using project = await assetProject({ logger });

    const appended = await project.eventStore.writer.append({
      assetType: "binary",
      assetId: "a1",
      eventType: "asset.deleted",
      eventData: { path: "a.png", kind: "binary" },
      actor: ACTOR,
      expectedVersion: 3
    });

    assert.ok(appended.err);
    assert.deepEqual(records.filter(({ level }) => level === "error"), []);
  });

  test("a failed open releases its event store subscriptions", async(t) => {
    await using eventStore = EventStore.persistence.memory();
    const activeSubscriptions = countSubscriptions(t, eventStore);
    const source = new MemoryAssetSource();
    t.mock.method(source, "folders", () => Promise.reject(new Error("folders unavailable")));

    await assert.rejects(
      createAssetBackend({ source, eventStore, reconcile: { watch: false } }),
      /folders unavailable/
    );

    assert.strictEqual(activeSubscriptions(), 0);
  });
});
