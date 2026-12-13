// Import Internal Dependencies
import {
  clamp,
  BYTE_MAX
} from "../math.ts";
import type { RGBA8 } from "../types.ts";

// CONSTANTS
const kChannels = ["r", "g", "b", "a"] as const;

export function isRGBA8(
  value: unknown
): value is RGBA8 {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return kChannels.every((key) => {
    const channel: unknown = Reflect.get(value, key);

    return typeof channel === "number" &&
      Number.isInteger(channel) &&
      channel >= 0 &&
      channel <= BYTE_MAX;
  });
}

export function equalRGBA8(
  left: RGBA8,
  right: RGBA8
): boolean {
  return left.r === right.r &&
    left.g === right.g &&
    left.b === right.b &&
    left.a === right.a;
}

export function toByte(
  channel: number
): number {
  return clamp(
    Math.round(channel * BYTE_MAX),
    0,
    BYTE_MAX
  );
}
