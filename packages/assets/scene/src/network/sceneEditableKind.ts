// Import Third-party Dependencies
import type {
  EditableDocumentKind,
  SyncedDocumentRoom
} from "@jolly-pixel/network/client";
import type { AssetRoomNotice } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { SCENE_KIND } from "../model/kinds.ts";
import type { SceneDocument } from "../model/SceneDocument.ts";
import { sceneCommandSchema } from "../model/SceneCommand.schema.ts";
import { sceneCommandProtocol } from "./sceneCommandProtocol.ts";
import {
  sceneDocumentKind,
  type SyncedSceneDocument
} from "./sceneDocumentKind.ts";
import type { SceneCommand } from "../model/types.ts";

export type SceneEditableKind = EditableDocumentKind<
  typeof SCENE_KIND,
  SyncedDocumentRoom<SceneDocument, AssetRoomNotice>,
  SyncedSceneDocument,
  SceneCommand
>;

export function sceneEditableKind(): SceneEditableKind {
  return {
    ...sceneDocumentKind(),
    commandSchema: sceneCommandSchema,
    commandProtocol: sceneCommandProtocol,
    localEdits: (synced) => synced.document
  };
}
