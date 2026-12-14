// Import Internal Dependencies
import type {
  BlockShapeJSON,
  Vector3JSON
} from "../types.ts";
import {
  shapeRim,
  type RimPoint
} from "./shapeRim.ts";

// CONSTANTS
const kConeBaseWeight = 0.75;
const kConeCentroidHeight = -0.25;

export function unitCentroid(
  shape: BlockShapeJSON
): Vector3JSON {
  switch (shape.type) {
    case "box":
    case "plane":
      return { x: 0, y: 0, z: 0 };
    case "cylinder": {
      const base = rimAreaCentroid(shapeRim(shape.sides));

      return { x: base.x, y: 0, z: base.y };
    }
    case "cone": {
      const base = rimAreaCentroid(shapeRim(shape.sides));

      return {
        x: base.x * kConeBaseWeight,
        y: kConeCentroidHeight,
        z: base.y * kConeBaseWeight
      };
    }
    case "torus": {
      const base = rimAreaCentroid(shapeRim(shape.sides));
      const reach = torusReach(shape.ringSides, shape.thickness);

      return { x: base.x * reach, y: 0, z: base.y * reach };
    }
  }
}

function rimAreaCentroid(
  rim: readonly RimPoint[]
): RimPoint {
  let area = 0;
  let x = 0;
  let y = 0;
  rim.forEach((point, index) => {
    const next = rim[(index + 1) % rim.length];
    const cross = (point.x * next.y) - (next.x * point.y);
    area += cross;
    x += (point.x + next.x) * cross;
    y += (point.y + next.y) * cross;
  });

  return {
    x: x / (3 * area),
    y: y / (3 * area)
  };
}

function torusReach(
  ringSides: number,
  thickness: number
): number {
  const radius = thickness / 2;
  const tube = Array.from({ length: ringSides }, (_, index) => {
    const angle = 2 * Math.PI * index / ringSides;

    return {
      x: 1 - radius + (radius * Math.cos(angle)),
      y: Math.sin(angle)
    };
  });
  let firstMoment = 0;
  let secondMoment = 0;
  tube.forEach((point, index) => {
    const next = tube[(index + 1) % tube.length];
    const cross = (point.x * next.y) - (next.x * point.y);
    firstMoment += (point.x + next.x) * cross / 6;
    secondMoment += ((point.x ** 2) + (point.x * next.x) + (next.x ** 2)) * cross / 12;
  });

  return 3 * secondMoment / (2 * firstMoment);
}
