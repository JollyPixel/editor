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
  ASSET_CREATED,
  ASSET_DELETED,
  ASSET_RENAMED,
  ASSET_UPDATED,
  CATALOG_CREATE_FOLDER,
  CATALOG_DELETE_FOLDER,
  CATALOG_MOVE_FOLDER,
  CATALOG_UNTAG,
  CatalogActivity,
  SNAPSHOT_ACTOR
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import type {
  AuditEntry,
  EditRunEntry
} from "#src/audit/node/AuditEntry.ts";
import { AuditLog } from "#src/audit/node/AuditLog.ts";
import { AuditRecorder } from "#src/audit/node/AuditRecorder.ts";

// CONSTANTS
const kMinute = 60_000;
const kAsset = "map";
const kAlice: EventStore.Actor = {
  type: "user",
  id: "alice"
};
const kWrite = {
  path: "map.bin",
  kind: "binary",
  hash: "h",
  size: 0,
  content: {
    type: "inline",
    data: new Uint8Array()
  }
};

class RecorderHarness implements AsyncDisposable {
  static async open(
    t: TestContext
  ): Promise<RecorderHarness> {
    t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });

    return new RecorderHarness(t, await AuditLog.open(null));
  }

  readonly events = EventStore.persistence.memory();
  readonly activity = new CatalogActivity();
  readonly summaries: string[][] = [];
  readonly recorder: AuditRecorder;
  #context: TestContext;
  #audit: AuditLog;

  constructor(
    context: TestContext,
    audit: AuditLog
  ) {
    this.#context = context;
    this.#audit = audit;
    this.recorder = new AuditRecorder({
      audit,
      eventStore: this.events,
      activity: this.activity,
      summarize: async(...range) => {
        this.summaries.push(range);

        return range.slice(1).join(" -> ");
      },
      retention: {
        keepRowsDays: null,
        keepVersionsDays: null
      }
    });
  }

  async at(
    minutes: number
  ): Promise<void> {
    this.#context.mock.timers.tick(minutes * kMinute - Date.now());
    await this.recorder.settled();
  }

  async append(
    eventType: string,
    eventData: object,
    actor = kAlice,
    assetId = kAsset
  ): Promise<number> {
    const event = (await this.events.writer.append({
      assetType: "binary",
      assetId,
      eventType,
      eventData,
      actor
    })).unwrap();
    await this.recorder.settled();

    return event.eventVersion;
  }

  async edit(
    id: string,
    assetId = kAsset
  ): Promise<void> {
    await this.append("binary.command", {}, {
      type: "user",
      id
    }, assetId);
  }

  snapshot(): Promise<number> {
    return this.append(ASSET_UPDATED, kWrite, SNAPSHOT_ACTOR);
  }

  rows(): AuditEntry[] {
    return this.#audit.page({
      withoutAccounts: false
    }, 100).map(({ entry }) => entry);
  }

  runs(): EditRunEntry[] {
    return this.rows().filter((entry) => entry.type === "edits");
  }

  edits(): string[] {
    return this.runs().map(({ actor, assetId, count, from, to }) => {
      const id = actor.type === "user" ? actor.id : actor.source;

      return `${id} ${assetId} x${count} ${from / kMinute}-${to / kMinute}`;
    });
  }

  async tagNames(): Promise<string[]> {
    const tags = await this.events.tags.list(kAsset);

    return tags.map(({ name }) => name).sort();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.recorder[Symbol.asyncDispose]();
    this.#audit.close();
  }
}

describe("AuditRecorder", () => {
  test("folds one actor's edits on one asset less than 5 minutes apart, around other actors", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, kWrite);
    await harness.edit("alice");
    await harness.at(1);
    await harness.edit("bob");
    await harness.at(2);
    await harness.edit("alice");
    await harness.edit("alice", "sky");
    await harness.at(8);
    await harness.edit("alice");

    assert.deepEqual(harness.edits(), [
      "alice map x1 8-8",
      "alice sky x1 2-2",
      "alice map x2 0-2",
      "bob map x1 1-1"
    ]);
  });

  test("keeps the versions around a run and summarizes them once it closes", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const created = await harness.append(ASSET_CREATED, kWrite);
    await harness.edit("alice");
    await harness.snapshot();
    await harness.at(1);
    await harness.edit("alice");
    const second = await harness.snapshot();
    const ends = [`history/${created}`, `history/${second}`];

    assert.deepEqual(harness.runs()[0].versions, { from: created, to: second });
    assert.deepEqual(await harness.tagNames(), ends);

    await harness.at(6);

    assert.deepEqual(harness.summaries, [[kAsset, ...ends]]);
    assert.equal(harness.runs()[0].summary, ends.join(" -> "));
  });

  test("keeps a moved run end that another run starts from", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.append(ASSET_CREATED, kWrite);
    await harness.edit("alice");
    const shared = await harness.snapshot();
    await harness.edit("bob");
    await harness.edit("alice");
    const last = await harness.snapshot();

    assert.ok((await harness.tagNames()).includes(`history/${shared}`));
    assert.deepEqual(harness.runs().map(({ versions }) => versions.to), [last, last]);
  });

  test("writes the count of a run still open when it stops", async(t) => {
    await using harness = await RecorderHarness.open(t);
    await harness.edit("alice");
    await harness.edit("alice");
    await harness.edit("alice");

    await harness.recorder[Symbol.asyncDispose]();

    assert.deepEqual(harness.edits(), ["alice map x3 0-0"]);
  });

  test("records lifecycle events and catalog activity as structure rows", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const at = {
      at: 0,
      actor: kAlice
    };
    await harness.append(ASSET_CREATED, kWrite);
    await harness.append(ASSET_RENAMED, {
      from: "map.bin",
      to: "maps/map.bin",
      kind: "binary",
      hash: "h"
    });
    await harness.append(ASSET_UPDATED, kWrite);
    await harness.append(ASSET_UPDATED, {
      ...kWrite,
      restoredFrom: {
        name: "v1",
        eventVersion: 1
      }
    });
    for (const applied of [
      { command: CATALOG_CREATE_FOLDER, path: "maps" },
      { command: CATALOG_MOVE_FOLDER, from: "maps", path: "levels" },
      { command: CATALOG_DELETE_FOLDER, path: "levels" },
      { command: CATALOG_UNTAG, assetId: kAsset, name: "v1" }
    ] as const) {
      harness.activity.emit("applied", { applied, actor: kAlice });
    }
    await harness.append(ASSET_DELETED, {
      path: "levels/map.bin",
      kind: "binary"
    });

    const asset = { type: "asset", ...at, assetId: kAsset };
    const folder = { type: "folder", ...at };
    assert.deepEqual(harness.rows().toReversed(), [
      { ...asset, action: "created", path: "map.bin" },
      { ...asset, action: "renamed", path: "maps/map.bin", previousPath: "map.bin" },
      { ...asset, action: "replaced", path: "map.bin" },
      { ...asset, action: "restored", path: "map.bin", tag: "v1" },
      { ...folder, action: "created", path: "maps" },
      { ...folder, action: "moved", path: "levels", previousPath: "maps" },
      { ...folder, action: "deleted", path: "levels" },
      { ...asset, type: "tag", action: "deleted", name: "v1" },
      { ...asset, action: "deleted", path: "levels/map.bin" }
    ]);
  });

  test("prunes kept versions and rows past their age, releasing only history points", async(t) => {
    await using harness = await RecorderHarness.open(t);
    const created = await harness.append(ASSET_CREATED, kWrite);
    await harness.edit("alice");
    await harness.snapshot();
    (await harness.events.tags.create({
      assetId: kAsset,
      name: "v1",
      eventVersion: created,
      actor: kAlice
    })).unwrap();
    await harness.at(40 * 24 * 60);

    harness.recorder.replaceRetention({
      keepRowsDays: null,
      keepVersionsDays: 30
    });
    await harness.recorder.settled();

    assert.deepEqual(harness.runs()[0].versions, { from: null, to: null });
    assert.deepEqual(await harness.tagNames(), ["v1"]);

    harness.recorder.replaceRetention({
      keepRowsDays: 30,
      keepVersionsDays: null
    });
    await harness.recorder.settled();

    assert.deepEqual(harness.rows(), []);
  });
});
