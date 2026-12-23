// Import Internal Dependencies
import { PixelBuffer } from "#src/buffer/PixelBuffer.ts";
import type { RGBA8, Vec2 } from "#src/types.ts";
import {
  BLUE,
  RED,
  TRANSPARENT
} from "./colors.ts";

// CONSTANTS
const kColors: Record<string, RGBA8> = {
  ".": TRANSPARENT,
  "#": RED,
  o: BLUE
};

export function findCells(
  rows: string[],
  cell = "#"
): Vec2[] {
  return rows.flatMap((row, y) => [...row].flatMap(
    (each, x) => (each === cell ? [{ x, y }] : [])
  ));
}

export function drawnBuffer(
  rows: string[]
): PixelBuffer {
  const buffer = new PixelBuffer({
    size: { x: rows[0].length, y: rows.length },
    maxSize: 32
  });
  for (const [cell, color] of Object.entries(kColors)) {
    buffer.drawPixels(findCells(rows, cell), color);
  }

  return buffer;
}

export function byRow(
  positions: Iterable<Vec2>
): Vec2[] {
  return [...positions].sort((a, b) => (a.y - b.y) || (a.x - b.x));
}
