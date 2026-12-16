// Import Internal Dependencies
import type { ArticleBlock } from "./readBlock.ts";

export interface HiddenBlock {
  readonly kind: "space" | "hidden";
  readonly raw: string;
}

export interface ShownBlock {
  readonly raw: string;
  readonly content: ArticleBlock;
}

export type Block = HiddenBlock | ShownBlock;

export function isShown(
  block: Block
): block is ShownBlock {
  return "content" in block;
}

export function isHeld(
  block: ShownBlock
): boolean {
  return block.raw === "" || block.content.open;
}
