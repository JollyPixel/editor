// Import Internal Dependencies
import type { LinePosition } from "./TextLines.ts";

// CONSTANTS
const kRevealKey = /^(\d+):(\d+)$/;

export function revealedPosition(
  key: string
): LinePosition | null {
  const match = kRevealKey.exec(key);

  return match === null ?
    null :
    {
      line: Number(match[1]) - 1,
      column: Number(match[2]) - 1
    };
}
