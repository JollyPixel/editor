// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import type {
  DocumentKind,
  PendingChanges,
  Room,
  SyncedDocument
} from "@jolly-pixel/network/client";

export type AssetDocumentKind<
  TDocument,
  TCommand = unknown,
  TMessage = unknown
> = DocumentKind<
  string,
  Room<TCommand, TMessage>,
  SyncedDocument<TDocument>
>;

export interface AssetRoomLease<
  TCommand = unknown,
  TMessage = unknown
> {
  readonly record: AssetRecordData;
  readonly room: Room<TCommand, TMessage>;

  release(): void;
}

export interface AssetLease<
  TDocument,
  TCommand = unknown,
  TMessage = unknown
> extends AssetRoomLease<TCommand, TMessage> {
  readonly document: TDocument;
  readonly ready: Promise<void>;
  readonly pendingChanges: PendingChanges;
}

export interface AssetOpener {
  open<TDocument, TCommand, TMessage>(
    kind: AssetDocumentKind<TDocument, TCommand, TMessage>,
    assetId: string,
    tag?: string | null
  ): AssetLease<TDocument, TCommand, TMessage>;
}
