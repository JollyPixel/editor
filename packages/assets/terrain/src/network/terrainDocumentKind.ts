// Import Third-party Dependencies
import {
  SyncedCommandDocument,
  type DocumentKind
} from "@jolly-pixel/network/client";
import type { AssetRoomNotice } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { TERRAIN_KIND } from "../asset/terrain.ts";
import { TerrainDocument } from "../model/TerrainDocument.ts";
import { terrainWriteKeys } from "./TerrainCommandKeys.ts";
import {
  TerrainPartsRoom,
  type TerrainAssetRoom
} from "./TerrainPartsRoom.ts";

export type SyncedTerrainDocument = SyncedCommandDocument<
  TerrainDocument,
  AssetRoomNotice
>;

export type TerrainDocumentKind = DocumentKind<
  typeof TERRAIN_KIND,
  TerrainAssetRoom,
  SyncedTerrainDocument
>;

export function terrainDocumentKind(): TerrainDocumentKind {
  return {
    kind: TERRAIN_KIND,
    syncDocument: (room) => {
      const document = new TerrainDocument();

      return new SyncedCommandDocument(
        new TerrainPartsRoom(room, document.stream),
        {
          document,
          keys: terrainWriteKeys
        }
      );
    }
  };
}
