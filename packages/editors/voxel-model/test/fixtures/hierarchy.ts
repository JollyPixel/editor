// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  BlockShapeJSON,
  VoxelModelCommand
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  ModelHierarchy,
  type BlockLocks,
  type HierarchyNode
} from "#src/model/index.ts";
import { createEditorHistory } from "#src/features/history/index.ts";
import { createModelFixture } from "./model.ts";
import { modelAccess } from "./modelAccess.ts";

// CONSTANTS
export const NO_MIRROR = { x: false, y: false, z: false };
export const TEXTURE_SIZE = { x: 256, y: 256 };
const kNoLocks: BlockLocks = { lockedBy: () => null };

export function createHierarchyFixture(
  locks: BlockLocks = kNoLocks
) {
  const fixture = createModelFixture();
  const { document, blocks } = fixture;
  const access = modelAccess();
  const history = createEditorHistory({ document });
  const hierarchy = new ModelHierarchy({
    document,
    edits: {
      record: (label, edit) => history.record("texture", label, edit)
    },
    textureSize: () => TEXTURE_SIZE,
    poses: blocks,
    access,
    locks
  });
  const commands: VoxelModelCommand[] = [];
  document.on("change", ({ command }) => commands.push(command));

  return {
    ...fixture,
    access,
    history,
    hierarchy,
    commands,
    actions: () => commands.splice(0).map(({ action }) => action),
    shape: () => readShape(hierarchy.nodes()),
    read(id: string) {
      const node = document.tree.nodes.block(id);
      assert.ok(node);

      return node;
    },
    create(
      name: string,
      shape?: BlockShapeJSON
    ): string {
      const id = hierarchy.createBlock(name, null, shape);
      assert.ok(id !== null);
      commands.length = 0;

      return id;
    },
    folder(
      name: string,
      parentId: string | null = null
    ): string {
      const id = hierarchy.createFolder(name, parentId);
      assert.ok(id !== null);
      commands.length = 0;

      return id;
    }
  };
}

function readShape(
  nodes: readonly HierarchyNode[]
): unknown[] {
  return nodes.map((node) => (
    node.children.length > 0 ? [node.name, readShape(node.children)] : node.name
  ));
}
