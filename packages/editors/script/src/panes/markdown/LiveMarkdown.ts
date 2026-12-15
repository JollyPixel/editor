// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";
import {
  textDocumentKind,
  type ScriptDocument
} from "@jolly-pixel/asset.script/client";
import type { RoomSource } from "@jolly-pixel/editor.host";
import {
  RoomGrants,
  type Room,
  type SyncedDocument
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  SCRIPT_CAPABILITY_TABLE,
  type ScriptGrants
} from "../../access/ScriptAccess.ts";
import { bindMarkdownEditing } from "./bindMarkdownEditing.ts";
import type { MarkdownView } from "./MarkdownView.ts";

export interface LiveMarkdownAsset {
  readonly kind: string;
  readonly id: string;
}

export interface LiveMarkdownOptions {
  rooms: RoomSource;
  asset: LiveMarkdownAsset;
  view: MarkdownView;
}

// CONSTANTS
const kSettleTimeoutMs = 3_000;

export class LiveMarkdown {
  static open(
    options: LiveMarkdownOptions
  ): LiveMarkdown {
    const { rooms, asset, view } = options;
    const room = rooms.room(new AssetRoom(asset.kind, asset.id).toString());
    const synced = textDocumentKind(asset.kind).syncDocument(room);
    room.join();

    return new LiveMarkdown(
      room,
      synced,
      new RoomGrants(room, SCRIPT_CAPABILITY_TABLE),
      view
    );
  }

  readonly ready: Promise<void>;

  #room: Room;
  #synced: SyncedDocument<ScriptDocument>;
  #grants: ScriptGrants;
  #unbind: (() => void) | null = null;
  #closed = false;

  constructor(
    room: Room,
    synced: SyncedDocument<ScriptDocument>,
    grants: ScriptGrants,
    view: MarkdownView
  ) {
    this.#room = room;
    this.#synced = synced;
    this.#grants = grants;
    this.ready = synced.ready.then(() => {
      if (!this.#closed) {
        this.#unbind = bindMarkdownEditing({
          view,
          document: synced.document,
          access: grants
        });
      }
    });
  }

  async close(): Promise<void> {
    if (this.#closed) {
      return;
    }

    this.#closed = true;
    this.#unbind?.();
    this.#unbind = null;
    const pending = this.#synced.pendingChanges;
    if (pending.pending > 0) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(settle, kSettleTimeoutMs);
        function settle(): void {
          clearTimeout(timer);
          pending.off("settled", settle);
          resolve();
        }
        pending.on("settled", settle);
      });
    }
    this.#grants.dispose();
    this.#synced.dispose();
    this.#room.leave();
  }
}
