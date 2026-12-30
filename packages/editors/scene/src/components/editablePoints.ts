// Import Third-party Dependencies
import type {
  ComponentChange,
  Vector3JSON
} from "@jolly-pixel/asset.scene/client";
import {
  convertSceneProperty,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  ComponentInspection,
  InspectedList
} from "./ComponentInspection.ts";
import { propertyValue } from "./scriptProperties.ts";

export interface EditablePoint {
  key: string;
  position: Vector3JSON;
  edit(position: Vector3JSON): ComponentChange;
}

function* listPoints(
  inspection: ComponentInspection,
  list: InspectedList
): IterableIterator<EditablePoint> {
  for (const [index, fields] of list.items.entries()) {
    for (const field of fields) {
      const { row, value } = field;
      if (row.control !== "vector" || row.point === undefined) {
        continue;
      }

      const position = new Systems.ComponentData(Systems.isJSONObject(value) ? value : {});
      yield {
        key: row.point,
        position: {
          x: position.number("x", 0),
          y: position.number("y", 0),
          z: position.number("z", 0)
        },
        edit: (next) => inspection.editItem(list, index, field, { ...next })
      };
    }
  }
}

export function* editablePoints(
  inspection: ComponentInspection
): IterableIterator<EditablePoint> {
  for (const field of inspection.rows) {
    if (field.kind === "list") {
      yield* listPoints(inspection, field);
      continue;
    }
    if (field.kind !== "field" || field.row.control !== "properties") {
      continue;
    }

    const properties = Systems.isJSONObject(field.value) ? field.value : {};
    for (const property of field.row.declared ?? []) {
      if (property.gizmo !== "point" || property.type !== "Vector3") {
        continue;
      }

      const { key } = property;
      const [x, y, z] = convertSceneProperty(propertyValue(properties, property), "Vector3");
      yield {
        key,
        position: { x, y, z },
        edit: (position) => inspection.edit(field, {
          ...properties,
          [key]: [position.x, position.y, position.z]
        })
      };
    }
  }
}
