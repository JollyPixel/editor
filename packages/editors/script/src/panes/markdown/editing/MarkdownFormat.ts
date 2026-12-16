// Import Internal Dependencies
import { HEADING_TAGS } from "../blocks/blockTags.ts";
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

export function textStyleAt(
  range: Range
): MarkdownTextStyle {
  const node = formattedNode(range);

  return closestElement(node, "pre") === null ?
    kStyles.get(closestElement(node, kHeadings)?.tagName ?? "") ?? "paragraph" :
    "code";
}

export function containerAt(
  range: Range
): MarkdownContainer | null {
  const node = formattedNode(range);
  const container = closestElement(node, "blockquote") ?? closestElement(node, "ol, ul");

  return kContainers.get(container?.tagName ?? "") ?? null;
}

export function selectedFormat(
  range: Range
): MarkdownFormat {
  const style = textStyleAt(range);
  const inline = new Set<InlineFormat | "link">();
  if (style !== "code") {
    const node = formattedNode(range);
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
  }

  return {
    style,
    container: containerAt(range),
    inline
  };
}

function formattedNode(
  range: Range
): Node {
  const { startContainer, startOffset } = range;

  return range.collapsed ?
    startContainer :
    startContainer.childNodes[startOffset] ?? startContainer;
}
