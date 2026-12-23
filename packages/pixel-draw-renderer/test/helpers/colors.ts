// Import Internal Dependencies
import type { RGBA8 } from "#src/types.ts";

export const RED: RGBA8 = { r: 255, g: 0, b: 0, a: 255 };
export const GREEN: RGBA8 = { r: 0, g: 255, b: 0, a: 255 };
export const BLACK: RGBA8 = { r: 0, g: 0, b: 0, a: 255 };
export const BLUE: RGBA8 = { r: 0, g: 0, b: 255, a: 255 };
export const WHITE: RGBA8 = { r: 255, g: 255, b: 255, a: 255 };
export const ERASE_COLOR: RGBA8 = { r: 9, g: 9, b: 9, a: 255 };
export const TRANSPARENT: RGBA8 = { r: 0, g: 0, b: 0, a: 0 };

export function rgba(
  color: RGBA8
): [number, number, number, number] {
  return [color.r, color.g, color.b, color.a];
}
