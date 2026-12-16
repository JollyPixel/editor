// Import Internal Dependencies
import { HEADING_TAGS } from "./blockTags.ts";
import { closestElement } from "./closestElement.ts";

export type InlineFormat = "bold" | "italic" | "strike" | "code";

export type MarkdownContainer = "quote" | "bullet-list" | "ordered-list";

export type MarkdownBlockType =
  | "paragraph"
  | "heading-1"
  | "heading-2"
  | "heading-3"
  | MarkdownContainer;

export type MarkdownTextStyle =
  | "paragraph"
  | "heading-1"
  | "heading-2"
  | "heading-3"
  | "heading-4"
  | "heading-5"
  | "heading-6"
  | "code";

export interface MarkdownFormat {
  readonly style: MarkdownTextStyle;
  readonly container: MarkdownContainer | null;
  readonly inline: ReadonlySet<InlineFormat | "link">;
}

// CONSTANTS
const kHeadings = HEADING_TAGS.join(", ").toLowerCase();
const kStyles: ReadonlyMap<string, MarkdownTextStyle> = new Map([
  ["H1", "heading-1"],
  ["H2", "heading-2"],
  ["H3", "heading-3"],
  ["H4", "heading-4"],
  ["H5", "heading-5"],
  ["H6", "heading-6"]
]);
const kContainers: ReadonlyMap<string, MarkdownContainer> = new Map([
  ["BLOCKQUOTE", "quote"],
  ["OL", "ordered-list"],
  ["UL", "bullet-list"]
]);

export const INLINE_COMMANDS: ReadonlyMap<InlineFormat, string> = new Map([
  ["bold", "bold"],
  ["italic", "italic"],
  ["strike", "strikeThrough"]
]);

export const PLAIN_FORMAT: MarkdownFormat = {
  style: "paragraph",
  container: null,
  inline: new Set()
};

export function markdownFormatAt(
  range: Range
): MarkdownFormat {
  const { startContainer, startOffset } = range;
  const child = startContainer.childNodes[startOffset];
  const node = range.collapsed || child === undefined ? startContainer : child;
  if (closestElement(node, "pre") !== null) {
    return {
      ...PLAIN_FORMAT,
      style: "code"
    };
  }

  const style = kStyles.get(closestElement(node, kHeadings)?.tagName ?? "") ?? "paragraph";
  const container = closestElement(node, "blockquote") ?? closestElement(node, "ol, ul");
  const inline = new Set<InlineFormat | "link">();
  for (const [format, command] of INLINE_COMMANDS) {
    if ((format !== "bold" || style === "paragraph") && document.queryCommandState(command)) {
      inline.add(format);
    }
  }
  if (closestElement(node, "code") !== null) {
    inline.add("code");
  }
  if (closestElement(node, "a") !== null) {
    inline.add("link");
  }

  return {
    style,
    container: kContainers.get(container?.tagName ?? "") ?? null,
    inline
  };
}
