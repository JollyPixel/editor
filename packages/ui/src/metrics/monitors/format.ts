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
} from "../../controls/math/types.ts";
import { roundToPrecision } from "../../core/numeric/precision.ts";

// CONSTANTS
const kAxes: readonly string[] = ["x", "y", "z", "w"];
const kDefaultPrecision = 2;

export function formatVector(
  value: Vec2Like | Vec3Like | Vec4Like,
  precision = kDefaultPrecision
): string {
  const parts: string[] = [];
  for (const axis of kAxes) {
    const component: unknown = Reflect.get(value, axis);
    if (typeof component === "number") {
      parts.push(
        String(roundToPrecision(component, precision))
      );
    }
  }

  return parts.join(", ");
}
