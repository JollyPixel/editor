// Import Third-party Dependencies
export {
  formatCount,
  formatDecimal,
  formatInteger,
  formatMilliseconds,
  formatPercent
} from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  Vec2Like,
  Vec3Like,
  Vec4Like
} from "../math/types.ts";
import { roundToPrecision } from "../numeric/precision.ts";

// CONSTANTS
const kAxes: readonly string[] = ["x", "y", "z", "w"];
const kDefaultPrecision = 2;

export function formatVector(
  value: Vec2Like | Vec3Like | Vec4Like,
  precision = kDefaultPrecision
): string {
  const record = value as unknown as Record<string, unknown>;
  const parts: string[] = [];
  for (const axis of kAxes) {
    const component = record[axis];
    if (typeof component === "number") {
      parts.push(
        String(roundToPrecision(component, precision))
      );
    }
  }

  return parts.join(", ");
}
