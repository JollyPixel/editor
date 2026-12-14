// Import Third-party Dependencies
import {
  InvalidEntryError,
  withBefore
} from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type {
  MaterialFolderJSON,
  VoxelModelCommand,
  VoxelModelCommandAction
} from "../types.ts";
import { MaterialSurface } from "../materials/MaterialSurface.ts";
import type { ModelTreeReader } from "../ModelTree.ts";
import type { ModelImages } from "./modelImages.ts";
import {
  entrySlot,
  existing,
  firstName,
  noWrites,
  nothingBefore,
  present,
  readded,
  type ModelCommandSpecs
} from "./ModelCommandSpec.ts";
import { materialValueRefs } from "./ModelValueRef.ts";

type MaterialAction = Extract<VoxelModelCommandAction, `material-${string}`>;

export const MATERIAL_COMMANDS: ModelCommandSpecs<MaterialAction> = {
  "material-added": {
    accepts: (tree, { material, beforeId }) => tree.materials.canAdd(material, beforeId) &&
      MaterialSurface.parse(material.surface) !== undefined,
    apply: (stores, { material, beforeId }) => stores.materials.add(material, beforeId),
    before: nothingBefore,
    slot: ({ material, beforeId }) => entrySlot("materials", material, beforeId),
    writes: noWrites,
    invert: (_tree, { material }) => [{ action: "material-removed", id: material.id }],
    label: ({ material }) => `Add material ${material.name}`
  },
  "material-folder-added": {
    accepts: (tree, { folder, beforeId }) => tree.materials.canAdd(folder, beforeId),
    apply: (stores, { folder, beforeId }) => stores.materials.add(folder, beforeId),
    before: nothingBefore,
    slot: ({ folder, beforeId }) => entrySlot("materials", folder, beforeId),
    writes: noWrites,
    invert: (_tree, { folder }) => [{ action: "material-removed", id: folder.id }],
    label: ({ folder }) => `Add folder ${folder.name}`
  },
  "material-moved": {
    accepts: (tree, { id, parentId, beforeId }) => tree.materials.canMove(id, parentId, beforeId),
    apply: (stores, { id, parentId, beforeId }) => stores.materials.move(id, parentId, beforeId),
    before: materialBefore,
    slot: ({ id, parentId, beforeId }) => {
      return {
        which: "materials",
        id,
        parentId,
        beforeId
      };
    },
    writes: noWrites,
    conflicts: ({ id }) => [{ kind: "material-parent", id }],
    invert: (tree, { id }) => {
      const entry = existing(tree.materials.get(id), "material", id);

      return [{
        action: "material-moved",
        id,
        parentId: entry.parentId,
        ...withBefore(tree.materials.findNextSibling(id))
      }];
    },
    label: (_command, before) => `Move ${firstName(before.materials)}`
  },
  "material-removed": {
    accepts: (tree, { id, keepContents }) => (keepContents === true ?
      tree.materials.get(id)?.kind === "folder" :
      tree.materials.has(id)),
    apply: (stores, { id, keepContents }) => {
      if (keepContents === true) {
        stores.materials.liftChildren(id);
      }
      const removed = new Set(stores.materials.peekSubtree(id).map((entry) => entry.id));
      stores.materials.remove(id);
      stores.nodes.dropMaterials(removed);
    },
    before: (tree, { id, keepContents }) => {
      if (keepContents === true) {
        const folder = tree.materials.get(id);

        return {
          materials: folder === undefined ? [] : [folder, ...tree.materials.listChildren(id)]
        };
      }

      const materials = tree.materials.subtreeFrom(id);
      const removed = new Set(materials.map((entry) => entry.id));

      return {
        nodes: tree.nodes.blocksUsingAny(removed),
        materials
      };
    },
    removes: ({ id }) => {
      return { which: "materials", id };
    },
    writes: noWrites,
    conflicts: ({ id }) => materialValueRefs(id),
    invert: (tree, { id, keepContents }) => (keepContents === true ?
      refoldMaterials(tree, id) :
      readdMaterials(tree, id)),
    label: (_command, before) => `Delete ${firstName(before.materials)}`
  },
  "material-renamed": {
    accepts: (tree, { id }) => tree.materials.has(id),
    apply: (stores, { id, name }) => stores.materials.rename(id, name),
    before: materialBefore,
    writes: ({ id }) => [{ kind: "material-name", id }],
    invert: (tree, { id }) => {
      const entry = existing(tree.materials.get(id), "material", id);

      return [{ action: "material-renamed", id, name: entry.name }];
    },
    label: (_command, before) => `Rename ${firstName(before.materials)}`
  },
  "material-changed": {
    accepts: (tree, { id, surface }) => tree.materials.material(id) !== undefined &&
      MaterialSurface.parsePatch(surface) !== undefined,
    apply: (stores, { id, surface }) => stores.materials.changeSurface(id, surface),
    before: materialBefore,
    writes: ({ id, surface }) => MaterialSurface.KEYS
      .filter((field) => surface[field] !== undefined)
      .map((field) => {
        return { kind: "material-surface", id, field };
      }),
    invert: (tree, { id, surface }) => {
      const material = existing(tree.materials.material(id), "material", id);
      const restored = new MaterialSurface({
        ...material.surface,
        ...surface
      }).changesTo(material.surface);

      return Object.keys(restored).length === 0 ?
        [] :
        [{ action: "material-changed", id, surface: restored }];
    },
    label: (_command, before) => `Edit ${firstName(before.materials)}`
  }
};

function materialBefore(
  tree: ModelTreeReader,
  command: { id: string; }
): Partial<ModelImages> {
  return { materials: present(tree.materials.get(command.id)) };
}

function readdMaterials(
  tree: ModelTreeReader,
  id: string
): VoxelModelCommand[] {
  const placed = readded(tree.materials, id, "material");
  const removed = new Set(placed.map(({ entry }) => entry.id));
  const readdedEntries = placed.map(({ entry, before }): VoxelModelCommand => (
    entry.kind === "folder" ?
      { action: "material-folder-added", folder: entry, ...before } :
      { action: "material-added", material: entry, ...before }
  ));
  const reassigned = tree.nodes.blocksUsingAny(removed).map(
    ({ id: blockId, materialId }): VoxelModelCommand => {
      return { action: "node-material-changed", id: blockId, materialId };
    }
  );

  return [...readdedEntries, ...reassigned];
}

function refoldMaterials(
  tree: ModelTreeReader,
  id: string
): VoxelModelCommand[] {
  const folder = existingFolder(tree, id);

  return [
    {
      action: "material-folder-added",
      folder,
      ...withBefore(tree.materials.findNextSibling(id))
    },
    ...tree.materials.listChildren(id).map((child): VoxelModelCommand => {
      return {
        action: "material-moved",
        id: child.id,
        parentId: id
      };
    })
  ];
}

function existingFolder(
  tree: ModelTreeReader,
  id: string
): MaterialFolderJSON {
  const entry = existing(tree.materials.get(id), "material", id);
  if (entry.kind !== "folder") {
    throw new InvalidEntryError("material", id, "is not a folder");
  }

  return entry;
}
