// Import Third-party Dependencies
import { ASSET_ROOM_PARTS } from "@jolly-pixel/asset-server/client";
import {
  DocumentSyncClient,
  SyncedDocument,
  type DocumentKind
} from "@jolly-pixel/network/client";
import type { TerrainManifest } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { TERRAIN_KIND } from "../../asset/terrain.ts";
import { terrainWriteKeys } from "../../model/command/terrainCommands.ts";
import { TerrainDocument } from "../../model/TerrainDocument.ts";
import type { TerrainImage } from "../../model/TerrainImage.ts";
import type {
  TerrainNetworkCommand,
  TerrainNotice,
  TerrainRoom
} from "../types.ts";
import { ChunkPartsChannel } from "./ChunkPartsChannel.ts";

export class SyncedTerrain extends SyncedDocument<TerrainDocument> {
  readonly document: TerrainDocument;

  #parts: ChunkPartsChannel;

  constructor(
    room: TerrainRoom
  ) {
    const document = new TerrainDocument();
    const parts = new ChunkPartsChannel(room, document.stream);
    const sync = new DocumentSyncClient<
      TerrainNetworkCommand,
      TerrainManifest,
      TerrainNotice,
      TerrainImage
    >(room, {
      document,
      keys: terrainWriteKeys,
      resolveSnapshot: (manifest) => parts.complete(manifest as TerrainManifest)
    });
    sync.on("notice", (notice) => {
      if (notice.type === ASSET_ROOM_PARTS) {
        parts.load(notice);
      }
    });
    super(sync);

    this.document = document;
    this.#parts = parts;
  }

  override dispose(): void {
    super.dispose();
    this.#parts.dispose();
  }
}

export type TerrainDocumentKind = DocumentKind<
  typeof TERRAIN_KIND,
  TerrainRoom,
  SyncedTerrain
>;

export function terrainDocumentKind(): TerrainDocumentKind {
  return {
    kind: TERRAIN_KIND,
    syncDocument: (room) => new SyncedTerrain(room)
  };
}
