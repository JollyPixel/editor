// Import Internal Dependencies
import { Island } from "./editing/Island.ts";

export interface HiddenBlock {
  readonly kind: "space" | "hidden";
  readonly raw: string;
}

export interface DraftBlock {
  readonly kind: "draft";
  readonly raw: "";
  readonly element: HTMLElement;
}

export interface WrittenBlock {
  readonly kind: "text" | "island";
  readonly raw: string;
  readonly element: HTMLElement;
}

export type ShownBlock = DraftBlock | WrittenBlock;

export type Block = HiddenBlock | ShownBlock;

export function isShown(
  block: Block
): block is ShownBlock {
  return "element" in block;
}

export function isHeld(
  block: ShownBlock
): boolean {
  return block.kind === "draft" || (block.kind === "island" && new Island(block.element).open);
}
