// Import Third-party Dependencies
import {
  changedMaterialFields,
  isCliffAngle,
  sameCliff,
  MATERIAL_SLOT_COUNT,
  MAX_TERRAIN_MATERIALS,
  TERRAIN_MATERIAL_FIELDS,
  type TerrainMaterialChanges,
  type TerrainMaterialField,
  type TerrainModelReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { TerrainImage } from "../TerrainImage.ts";
import type {
  TerrainCommand,
  TerrainCommandFor
} from "../types.ts";
import type { TerrainCommandSpecs } from "./TerrainCommandSpec.ts";
import type { TerrainWrite } from "./TerrainWrite.ts";

export type TerrainMaterialAction =
  | "material-added"
  | "material-updated"
  | "material-removed"
  | "texture-size-changed"
  | "cliff-changed";
export type TerrainMaterialCommand = TerrainCommandFor<TerrainMaterialAction>;

// CONSTANTS
export const MATERIAL_COMMANDS: TerrainCommandSpecs<TerrainMaterialAction> = {
  "material-added": {
    label: "Add material",
    accepts: ({ materials }, { material }) => materials.material(material.id) === undefined &&
      material.slot < MATERIAL_SLOT_COUNT &&
      materials.materialAt(material.slot) === undefined &&
      materials.size < MAX_TERRAIN_MATERIALS,
    apply: ({ materials }, { material }) => materials.add(material),
    image: (model, { material }) => materialImage(model, material.id),
    invert: (_model, { material }) => [{ action: "material-removed", id: material.id }],
    writes: ({ material }) => wholeMaterialWrites(material.id)
  },

  "material-updated": {
    label: "Edit material",
    accepts: ({ materials }, { id, changes }) => materials.material(id) !== undefined &&
      changedMaterialFields(changes).length > 0,
    apply: ({ materials }, { id, changes }) => materials.update(id, changes),
    image: (model, { id }) => materialImage(model, id),
    invert: ({ materials }, command) => {
      const material = materials.material(command.id);
      if (material === undefined) {
        return [];
      }

      const changes: TerrainMaterialChanges = {};
      for (const field of changedMaterialFields(command.changes)) {
        Object.assign(changes, { [field]: material[field] });
      }

      return [{ action: "material-updated", id: command.id, changes }];
    },
    writes: ({ id, changes }) => changedMaterialFields(changes).map(
      (field) => fieldWrite(id, field)
    )
  },

  "material-removed": {
    label: "Remove material",
    accepts: ({ materials }, { id }) => materials.material(id) !== undefined,
    apply: ({ materials }, { id }) => materials.remove(id),
    image: (model, { id }) => materialImage(model, id),
    invert: ({ materials }, { id }) => {
      const material = materials.material(id);

      return material === undefined ? [] : [{ action: "material-added", material }];
    },
    writes: ({ id }) => wholeMaterialWrites(id)
  },

  "texture-size-changed": {
    label: "Change texture size",
    accepts: ({ materials }, { size }) => size !== materials.textureSize,
    apply: ({ materials }, { size }) => {
      materials.textureSize = size;
    },
    image: ({ materials }) => {
      return { textureSize: materials.textureSize };
    },
    invert: ({ materials }) => [{ action: "texture-size-changed", size: materials.textureSize }],
    writes: () => [{
      key: "terrain:texture-size",
      read: ({ materials }) => materials.textureSize
    }]
  },

  "cliff-changed": {
    label: "Change cliff material",
    accepts: ({ materials }, { cliff }) => isCliffAngle(cliff.angle) && !sameCliff(cliff, materials.cliff),
    apply: ({ materials }, { cliff }) => {
      materials.cliff = cliff;
    },
    image: ({ materials }) => {
      return { cliff: materials.cliff };
    },
    invert: ({ materials }) => [{ action: "cliff-changed", cliff: materials.cliff }],
    writes: () => [
      {
        key: "terrain:cliff:material",
        read: ({ materials }) => materials.cliff.material
      },
      {
        key: "terrain:cliff:angle",
        read: ({ materials }) => materials.cliff.angle
      }
    ]
  }
};

export function isMaterialCommand(
  command: TerrainCommand
): command is TerrainMaterialCommand {
  return command.action in MATERIAL_COMMANDS;
}

function materialImage(
  { materials }: TerrainModelReader,
  id: string
): Partial<TerrainImage> {
  return {
    materials: [{ id, material: materials.material(id) ?? null }]
  };
}

function wholeMaterialWrites(
  id: string
): TerrainWrite[] {
  return [
    {
      key: `material:${id}`,
      read: ({ materials }) => materials.material(id) !== undefined
    },
    ...TERRAIN_MATERIAL_FIELDS.map((field) => fieldWrite(id, field))
  ];
}

function fieldWrite(
  id: string,
  field: TerrainMaterialField
): TerrainWrite {
  return {
    key: `material:${id}:${field}`,
    read: ({ materials }) => materials.material(id)?.[field]
  };
}
