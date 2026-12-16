// Import Internal Dependencies
import { BLOCK_TOKENS } from "./blockTags.ts";
import { CodeBlock } from "./CodeBlock.ts";
import { Island } from "./Island.ts";
import { TextBlock } from "./TextBlock.ts";

export type ArticleBlock = TextBlock | CodeBlock | Island;

export function isBlock(
  node: Node
): boolean {
  return node instanceof HTMLElement && (BLOCK_TOKENS.has(node.tagName) || Island.holds(node));
}

export function readBlock(
  element: HTMLElement
): ArticleBlock {
  if (Island.holds(element)) {
    return new Island(element);
  }

  return element.tagName === "PRE" ? new CodeBlock(element) : new TextBlock(element);
}
