// Import Node.js Dependencies
import path from "node:path";

// Import Internal Dependencies
import { PLAYER_PAGE_FILE } from "../play/playPage.ts";

// CONSTANTS
export const PLAYER_ROOT = path.join(import.meta.dirname, "..", "..");
export const PLAYER_PAGE_SOURCE = path.join(PLAYER_ROOT, PLAYER_PAGE_FILE);

export function posixPath(
  ...segments: string[]
): string {
  return path.join(...segments).split(path.sep).join(path.posix.sep);
}
