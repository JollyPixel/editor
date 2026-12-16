// Import Internal Dependencies
import type { MarkdownBlockType } from "./MarkdownFormat.ts";

// CONSTANTS
const kMarkers: ReadonlyMap<string, MarkdownBlockType> = new Map([
  ["#", "heading-1"],
  ["##", "heading-2"],
  ["###", "heading-3"],
  [">", "quote"],
  ["-", "bullet-list"],
  ["*", "bullet-list"],
  ["+", "bullet-list"],
  ["1.", "ordered-list"],
  ["1)", "ordered-list"]
]);
const kFence = /^```([^\s`]*)$/;

export function typedBlockType(
  text: string
): MarkdownBlockType | null {
  return kMarkers.get(text) ?? null;
}

export function typedFenceLanguage(
  text: string
): string | null {
  return kFence.exec(text)?.[1] ?? null;
}
