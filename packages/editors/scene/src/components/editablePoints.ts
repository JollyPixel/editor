// Import Third-party Dependencies
import type {
  ComponentChange,
  Vector3JSON
} from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { ComponentInspection } from "./ComponentInspection.ts";
import {
  propertyValue,
  vectorProperty
} from "./scriptProperties.ts";

export interface EditablePoint {
  key: string;
  position: Vector3JSON;
  edit(position: Vector3JSON): ComponentChange;
}

export function* editablePoints(
  inspection: ComponentInspection
): IterableIterator<EditablePoint> {
  for (const field of inspection.rows) {
    if (field.kind !== "field" || field.row.control !== "properties") {
      continue;
    }

    const properties = Systems.isJSONObject(field.value) ? field.value : {};
    for (const property of field.row.declared ?? []) {
      if (property.gizmo !== "point" || property.type !== "Vector3") {
        continue;
      }

      const { key } = property;
      const [x, y, z] = vectorProperty(propertyValue(properties, property), 3);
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
