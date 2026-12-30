// Import Internal Dependencies
import type { Actor } from "../actor/Actor.ts";
import { ActorComponent } from "../actor/ActorComponent.ts";
import type { Vector3JSON } from "../systems/scene/file/SceneFile.ts";

export interface NamedPoint {
  name: string;
  position: Vector3JSON;
}

export interface PointsData {
  points: NamedPoint[];
}

export function normalizePoints(
  points: Iterable<NamedPoint>
): NamedPoint[] {
  const named = Array.from(points, ({ name, position: { x, y, z } }) => {
    return {
      name: name.trim() || "Point",
      position: {
        x: Number.isFinite(x) ? x : 0,
        y: Number.isFinite(y) ? y : 0,
        z: Number.isFinite(z) ? z : 0
      }
    };
  });
  const reserved = new Set(named.map(({ name }) => name));
  const given = new Set<string>();
  for (const point of named) {
    const { name } = point;
    if (given.has(name)) {
      let suffix = 2;
      while (reserved.has(`${name} ${suffix}`)) {
        suffix++;
      }
      point.name = `${name} ${suffix}`;
      reserved.add(point.name);
    }
    given.add(point.name);
  }

  return named;
}

export class Points extends ActorComponent {
  #positions = new Map<string, Vector3JSON>();

  constructor(
    actor: Actor,
    options: PointsData = { points: [] }
  ) {
    super({
      actor,
      typeName: "Points"
    });
    for (const { name, position } of normalizePoints(options.points)) {
      this.#positions.set(name, position);
    }
  }

  get(
    name: string
  ): Vector3JSON | null {
    const position = this.#positions.get(name);

    return position === undefined ? null : { ...position };
  }

  * entries(): IterableIterator<NamedPoint> {
    for (const [name, position] of this.#positions) {
      yield {
        name,
        position: { ...position }
      };
    }
  }
}
