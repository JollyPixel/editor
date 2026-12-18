// Import Third-party Dependencies
import type { NetworkCommandHeader } from "@jolly-pixel/network";

// Import Internal Dependencies
import { BlockFlip } from "#src/model/nodes/BlockFlip.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";
import { BlockShape } from "#src/model/shape/BlockShape.ts";
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import {
  REFERENCE_IMAGE_DEFAULTS,
  type ReferenceImageJSON
} from "#src/model/reference/ReferenceImage.ts";
import type {
  BlockNodeJSON,
  BlockTransformJSON,
  FolderNodeJSON,
  MaterialFolderJSON,
  ModelMaterialJSON,
  UVLayoutData,
  VoxelModelCommand
} from "#src/model/types.ts";
import type { VoxelModelNetworkCommand } from "#src/network/types.ts";

// CONSTANTS
export const TRANSFORM: BlockTransformJSON = BlockTransform.create();
export const UV: UVLayoutData = {
  state: "stacked",
  rect: { x: 0, y: 0, width: 16, height: 16 }
};

export const REFERENCE_IMAGE: ReferenceImageJSON = {
  ...REFERENCE_IMAGE_DEFAULTS,
  id: "concept",
  kind: "texture"
};

let seq = 0;

export function networkCommand<T extends VoxelModelCommand>(
  command: T,
  overrides: Partial<NetworkCommandHeader> = {}
): T & VoxelModelNetworkCommand {
  seq++;

  return {
    ...command,
    clientId: "client-A",
    seq,
    timestamp: 1000 + seq,
    ...overrides
  } as T & VoxelModelNetworkCommand;
}

export function blockNode(
  id: string,
  parentId: string | null = null
): BlockNodeJSON {
  return {
    kind: "block",
    id,
    parentId,
    name: id,
    transform: TRANSFORM,
    flipAxes: { ...BlockFlip.none },
    shape: { ...BlockShape.box },
    uv: UV
  };
}

export function folderNode(
  id: string,
  parentId: string | null = null
): FolderNodeJSON {
  return {
    kind: "folder",
    id,
    parentId,
    name: id
  };
}

export function blockAdded(
  id: string,
  parentId: string | null = null
): VoxelModelCommand {
  return {
    action: "node-added",
    node: blockNode(id, parentId)
  };
}

export function folderAdded(
  id: string,
  parentId: string | null = null
): VoxelModelCommand {
  return {
    action: "node-added",
    node: folderNode(id, parentId)
  };
}

export function material(
  id: string,
  parentId: string | null = null
): ModelMaterialJSON {
  return {
    kind: "material",
    id,
    parentId,
    name: id,
    surface: MaterialSurface.create()
  };
}

export function materialFolder(
  id: string,
  parentId: string | null = null
): MaterialFolderJSON {
  return {
    kind: "folder",
    id,
    parentId,
    name: id
  };
}

export function materialAdded(
  id: string,
  parentId: string | null = null
): VoxelModelCommand {
  return {
    action: "material-added",
    material: material(id, parentId)
  };
}

export function materialFolderAdded(
  id: string,
  parentId: string | null = null
): VoxelModelCommand {
  return {
    action: "material-folder-added",
    folder: materialFolder(id, parentId)
  };
}
