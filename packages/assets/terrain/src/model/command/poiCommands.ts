// Import Third-party Dependencies
import {
  changedPoiFields,
  ChunkCoord,
  MAX_POINTS_OF_INTEREST,
  POI_FIELDS,
  type PointOfInterestChanges,
  type PointOfInterestChunk,
  type PointOfInterestField,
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

export type TerrainPoiAction = "poi-added" | "poi-updated" | "poi-removed";
export type TerrainPoiCommand = TerrainCommandFor<TerrainPoiAction>;

// CONSTANTS
export const POI_COMMANDS: TerrainCommandSpecs<TerrainPoiAction> = {
  "poi-added": {
    label: "Add point of interest",
    accepts: ({ pointsOfInterest }, { poi }) => pointsOfInterest.pointOfInterest(poi.id) === undefined &&
      pointsOfInterest.size < MAX_POINTS_OF_INTEREST &&
      hasUniqueChunks(poi.chunks),
    apply: ({ pointsOfInterest }, { poi }) => pointsOfInterest.add(poi),
    image: (model, { poi }) => poiImage(model, poi.id),
    invert: (_model, { poi }) => [{ action: "poi-removed", id: poi.id }],
    writes: ({ poi }) => wholePoiWrites(poi.id)
  },

  "poi-updated": {
    label: "Edit point of interest",
    accepts: ({ pointsOfInterest }, { id, changes }) => pointsOfInterest.pointOfInterest(id) !== undefined &&
      changedPoiFields(changes).length > 0 &&
      hasUniqueChunks(changes.chunks ?? []),
    apply: ({ pointsOfInterest }, { id, changes }) => pointsOfInterest.update(id, changes),
    image: (model, { id }) => poiImage(model, id),
    invert: ({ pointsOfInterest }, command) => {
      const point = pointsOfInterest.pointOfInterest(command.id);
      if (point === undefined) {
        return [];
      }

      const changes: PointOfInterestChanges = {};
      for (const field of changedPoiFields(command.changes)) {
        Object.assign(changes, { [field]: point[field] });
      }

      return [{ action: "poi-updated", id: command.id, changes }];
    },
    writes: ({ id, changes }) => changedPoiFields(changes).map((field) => fieldWrite(id, field))
  },

  "poi-removed": {
    label: "Remove point of interest",
    accepts: ({ pointsOfInterest }, { id }) => pointsOfInterest.pointOfInterest(id) !== undefined,
    apply: ({ pointsOfInterest }, { id }) => pointsOfInterest.remove(id),
    image: (model, { id }) => poiImage(model, id),
    invert: ({ pointsOfInterest }, { id }) => {
      const poi = pointsOfInterest.pointOfInterest(id);

      return poi === undefined ? [] : [{ action: "poi-added", poi }];
    },
    writes: ({ id }) => wholePoiWrites(id)
  }
};

export function isPoiCommand(
  command: TerrainCommand
): command is TerrainPoiCommand {
  return command.action in POI_COMMANDS;
}

function poiImage(
  { pointsOfInterest }: TerrainModelReader,
  id: string
): Partial<TerrainImage> {
  return {
    pointsOfInterest: [{ id, poi: pointsOfInterest.pointOfInterest(id) ?? null }]
  };
}

function wholePoiWrites(
  id: string
): TerrainWrite[] {
  return [
    {
      key: `poi:${id}`,
      read: ({ pointsOfInterest }) => pointsOfInterest.pointOfInterest(id) !== undefined
    },
    ...POI_FIELDS.map((field) => fieldWrite(id, field))
  ];
}

function fieldWrite(
  id: string,
  field: PointOfInterestField
): TerrainWrite {
  return {
    key: `poi:${id}:${field}`,
    read: ({ pointsOfInterest }) => pointsOfInterest.pointOfInterest(id)?.[field]
  };
}

function hasUniqueChunks(
  chunks: readonly PointOfInterestChunk[]
): boolean {
  return new Set(chunks.map(({ x, z }) => new ChunkCoord(x, z).key)).size === chunks.length;
}
