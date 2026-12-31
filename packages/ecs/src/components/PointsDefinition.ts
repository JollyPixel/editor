// Import Internal Dependencies
import type { Actor } from "../actor/Actor.ts";
import type { ActorComponent } from "../actor/ActorComponent.ts";
import type { JSONObject } from "../systems/scene/file/SceneFile.ts";
import {
  ComponentData,
  isJSONObject
} from "../systems/scene/file/definitions/ComponentData.ts";
import type { ComponentDefinition } from "../systems/scene/file/definitions/ComponentDefinition.ts";
import {
  normalizePoints,
  Points,
  type PointsData
} from "./Points.ts";

export class PointsDefinition implements ComponentDefinition<PointsData, Points> {
  readonly type = "Points";
  readonly className = "Points";

  parse(
    data: Readonly<JSONObject>
  ): PointsData {
    const items = Array.isArray(data.points) ? data.points : [];
    const points = items.filter(isJSONObject).map((item) => {
      const fields = new ComponentData(item);
      const position = fields.object("position");

      return {
        name: fields.string("name", ""),
        position: {
          x: position?.number("x", 0) ?? 0,
          y: position?.number("y", 0) ?? 0,
          z: position?.number("z", 0) ?? 0
        }
      };
    });

    return { points: normalizePoints(points) };
  }

  create(
    actor: Actor,
    data: PointsData
  ): Points {
    return actor.addComponentAndGet(Points, data);
  }

  owns(
    component: ActorComponent
  ): component is Points {
    return component.constructor === Points;
  }

  capture(
    component: Points
  ): JSONObject {
    return {
      points: Array.from(component.entries(), ({ name, position }) => {
        return {
          name,
          position: { ...position }
        };
      })
    };
  }
}
