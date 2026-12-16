// CONSTANTS
export const HEADING_TAGS = ["H1", "H2", "H3", "H4", "H5", "H6"];
export const LINE_TAGS: ReadonlySet<string> = new Set(["P", ...HEADING_TAGS, "LI"]);
export const LIST_TAGS: ReadonlySet<string> = new Set(["OL", "UL"]);
export const BLOCK_TOKENS: ReadonlyMap<string, string> = new Map([
  ["P", "paragraph"],
  ...HEADING_TAGS.map((tag): [string, string] => [tag, "heading"]),
  ["OL", "list"],
  ["UL", "list"],
  ["BLOCKQUOTE", "blockquote"],
  ["PRE", "code"]
]);
