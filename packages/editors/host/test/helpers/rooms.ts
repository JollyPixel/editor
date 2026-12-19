// Import Third-party Dependencies
import {
  CATALOG_CHANGED,
  CATALOG_SNAPSHOT,
  type CatalogMessage
} from "@jolly-pixel/asset-server/client";
import type {
  AssetRecordData,
  AssetReferenceData
} from "@jolly-pixel/asset";
import { Emitter } from "@openally/emitt";
import {
  SyncedDocument,
  type ChangeOutbox,
  type DocumentSync,
  type Room
} from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import type { AssetDocumentKind } from "#src/lease/AssetLease.ts";

export class FakeClient {
  readonly rooms = new Map<string, FakeRoom>();
  destroyed = false;

  room(
    name: string
  ): Room {
    let room = this.rooms.get(name);
    if (room === undefined) {
      room = new FakeRoom({ id: name });
      this.rooms.set(name, room);
    }

    return room;
  }

  destroy(): void {
    this.destroyed = true;
  }

  fakeRoom(
    name: string
  ): FakeRoom {
    const room = this.rooms.get(name);
    if (room === undefined) {
      throw new Error(`no room ${name}`);
    }

    return room;
  }
}

export function snapshotMessage(
  assets: AssetRecordData[],
  dependencies: Record<string, AssetReferenceData[]> = {}
): CatalogMessage {
  return {
    type: CATALOG_SNAPSHOT,
    manifest: {
      version: 1,
      assets
    },
    dependencies,
    folders: []
  };
}

export function changedMessage(
  assetId: string,
  record: AssetRecordData | null,
  dependencies?: AssetReferenceData[]
): CatalogMessage {
  return {
    type: CATALOG_CHANGED,
    changes: [{
      eventType: record === null ? "asset.deleted" : "asset.updated",
      assetId,
      record,
      dependencies
    }]
  };
}

export class FakeDocumentSync extends Emitter<{
  settled: () => void;
  unsettled: () => void;
}> implements DocumentSync {
  readonly ready = false;
  readonly loading = Promise.withResolvers<void>();
  pending = 0;
  outbox: ChangeOutbox | null = null;
  destroyed = false;

  whenReady(): Promise<void> {
    return this.loading.promise;
  }

  destroy(): void {
    this.destroyed = true;
  }

  keepIn(
    outbox: ChangeOutbox
  ): void {
    this.outbox = outbox;
  }

  edit(): void {
    this.pending++;
    if (this.pending === 1) {
      this.emit("unsettled");
    }
  }

  acknowledge(): void {
    this.pending = 0;
    this.emit("settled");
  }
}

export class FakeDocument {
  readonly room: Room;
  readonly changes = new FakeDocumentSync();

  get disposed(): boolean {
    return this.changes.destroyed;
  }

  constructor(
    room: Room
  ) {
    this.room = room;
  }
}

class FakeSyncedDocument extends SyncedDocument<FakeDocument> {
  readonly document: FakeDocument;

  constructor(
    document: FakeDocument
  ) {
    super(document.changes);
    this.document = document;
  }
}

export interface FakeDocumentKind extends AssetDocumentKind<FakeDocument> {
  readonly documents: FakeDocument[];
  resolveAll(): void;
  rejectAll(error: Error): void;
}

export function fakeDocumentKind(
  kind: string
): FakeDocumentKind {
  const documents: FakeDocument[] = [];
  const pending: FakeDocumentSync[] = [];

  return {
    kind,
    documents,
    resolveAll: () => {
      for (const { loading } of pending.splice(0)) {
        loading.resolve();
      }
    },
    rejectAll: (error) => {
      for (const { loading } of pending.splice(0)) {
        loading.reject(error);
      }
    },
    syncDocument(room): SyncedDocument<FakeDocument> {
      const document = new FakeDocument(room);
      documents.push(document);
      pending.push(document.changes);

      return new FakeSyncedDocument(document);
    }
  };
}

export function record(
  id: string,
  kind: string
): AssetRecordData {
  return {
    id,
    kind,
    path: `${id}.${kind}`
  };
}
