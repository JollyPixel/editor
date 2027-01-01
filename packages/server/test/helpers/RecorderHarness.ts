// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import {
  ASSET_UPDATED,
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
import { recordingLogger } from "./recordingLogger.ts";

// CONSTANTS
export const MINUTE = 60_000;
export const ASSET_ID = "map";
export const ALICE: EventStore.Actor = {
  type: "user",
  id: "alice"
};
export const WRITE = {
  path: "map.bin",
  kind: "binary",
  hash: "h",
  size: 0,
  content: {
    type: "inline",
    data: new Uint8Array()
  }
};

export class RecorderHarness implements AsyncDisposable {
  static async open(
    t: TestContext
  ): Promise<RecorderHarness> {
    t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });

    return new RecorderHarness(t, await AuditLog.open(null));
  }

  static async reopen(
    context: TestContext,
    events: EventStore.EventStore
  ): Promise<RecorderHarness> {
    return new RecorderHarness(context, await AuditLog.open(null), events);
  }

  readonly events: EventStore.EventStore;
  readonly activity = new CatalogActivity();
  readonly summaries: string[][] = [];
  readonly recorder: AuditRecorder;
  #context: TestContext;
  #audit: AuditLog;

  constructor(
    context: TestContext,
    audit: AuditLog,
    events = EventStore.persistence.memory()
  ) {
    this.events = events;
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
      },
      logger: recordingLogger().logger
    });
  }

  async at(
    minutes: number
  ): Promise<void> {
    this.#context.mock.timers.tick(minutes * MINUTE - Date.now());
    await this.recorder.settled();
  }

  async append(
    eventType: string,
    eventData: object,
    actor = ALICE,
    assetId = ASSET_ID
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
    assetId = ASSET_ID
  ): Promise<void> {
    await this.append("binary.command", {}, {
      type: "user",
      id
    }, assetId);
  }

  snapshot(): Promise<number> {
    return this.append(ASSET_UPDATED, WRITE, SNAPSHOT_ACTOR);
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

      return `${id} ${assetId} x${count} ${from / MINUTE}-${to / MINUTE}`;
    });
  }

  async tagNames(): Promise<string[]> {
    const tags = await this.events.tags.list(ASSET_ID);

    return tags.map(({ name }) => name).sort();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.recorder[Symbol.asyncDispose]();
    this.#audit.close();
  }
}
