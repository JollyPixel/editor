// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { NetworkCommandHeader } from "@jolly-pixel/network";

// Import Internal Dependencies
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import { ModelTree } from "#src/model/ModelTree.ts";
import { BlockFlip } from "#src/model/nodes/BlockFlip.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";
import {
  REFERENCE_IMAGE_DEFAULTS,
  type ReferenceImageJSON
} from "#src/model/reference/ReferenceImage.ts";
import { BlockShape } from "#src/model/shape/BlockShape.ts";
import type {
  BlockNodeJSON,
  BlockTransformJSON,
  FolderNodeJSON,
  ModelMaterialJSON,
  UVLayoutData,
  VoxelModelCommand,
  VoxelModelSnapshot
} from "#src/model/types.ts";
import type { VoxelModelNetworkCommand } from "#src/network/types.ts";

type CommandWith<TAction extends VoxelModelCommand["action"]> = Extract<
  VoxelModelCommand,
  { action: TAction; }
>;

// CONSTANTS
export const TRANSFORM: BlockTransformJSON = BlockTransform.create();
export const UV: UVLayoutData = {
  state: "stacked",
  rect: { x: 0, y: 0, width: 16, height: 16 }
};
export const TEXTURE = {
  id: "texture-1",
  kind: "pixelart"
};
export const REFERENCE_IMAGE: ReferenceImageJSON = {
  ...REFERENCE_IMAGE_DEFAULTS,
  id: "concept",
  kind: "texture"
};
export const WALK = { id: "walk", kind: "voxelanimation", bindings: [] };
export const EMPTY_MODEL: VoxelModelSnapshot = {
  nodes: [],
  materials: [],
  animationSets: [],
  referenceImage: null
};

let seq = 0;

export function networkCommand(
  command: VoxelModelCommand,
  header: Partial<NetworkCommandHeader> = {}
): VoxelModelNetworkCommand {
  seq++;

  return {
    ...command,
    clientId: "client-A",
    seq,
    timestamp: 1000 + seq,
    ...header
  };
}

export function blockNode(
  id: string,
  parentId: string | null = null,
  fields: Partial<BlockNodeJSON> = {}
): BlockNodeJSON {
  return {
    kind: "block",
    id,
    parentId,
    name: id,
    transform: TRANSFORM,
    flipAxes: { ...BlockFlip.none },
    shape: { ...BlockShape.box },
    uv: UV,
    ...fields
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

export function material(
  id: string,
  parentId: string | null = null
): ModelMaterialJSON {
  return {
    ...folderNode(id, parentId),
    kind: "material",
    surface: MaterialSurface.create()
  };
}

export function blockAdded(
  id: string,
  parentId: string | null = null,
  fields: Partial<BlockNodeJSON> = {}
): CommandWith<"node-added"> {
  return {
    action: "node-added",
    node: blockNode(id, parentId, fields)
  };
}

export function folderAdded(
  id: string,
  parentId: string | null = null
): CommandWith<"node-added"> {
  return {
    action: "node-added",
    node: folderNode(id, parentId)
  };
}

export function materialAdded(
  id: string,
  parentId: string | null = null
): CommandWith<"material-added"> {
  return {
    action: "material-added",
    material: material(id, parentId)
  };
}

export function materialFolderAdded(
  id: string,
  parentId: string | null = null
): CommandWith<"material-folder-added"> {
  return {
    action: "material-folder-added",
    folder: folderNode(id, parentId)
  };
}

export function createTree(
  ...commands: VoxelModelCommand[]
): ModelTree {
  const tree = new ModelTree();
  for (const command of commands) {
    assert.ok(tree.accepts(command), JSON.stringify(command));
    tree.apply(command);
  }

  return tree;
}

export function assertVerdicts(
  tree: ModelTree,
  accepted: readonly VoxelModelCommand[],
  refused: readonly VoxelModelCommand[]
): void {
  for (const [commands, verdict] of [[accepted, true], [refused, false]] as const) {
    for (const command of commands) {
      assert.equal(tree.accepts(command), verdict, JSON.stringify(command));
    }
  }
}

export function ids(
  entries: Iterable<{ id: string; }>
): string[] {
  return Array.from(entries, ({ id }) => id);
}
