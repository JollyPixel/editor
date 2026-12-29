// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import type { Room } from "@jolly-pixel/network/client";

export interface AssetDependency<
  TDocument = unknown
> {
  readonly record: AssetRecordData;
  readonly room: Room;
  readonly document: TDocument;
  readonly ready: Promise<void>;
}
