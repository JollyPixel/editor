// Import Internal Dependencies
import type { EditableBlock } from "./EditableBlock.ts";
import { fillEmptyLines } from "./emptyLines.ts";
import { MarkdownWriter } from "./MarkdownWriter.ts";

export class TextBlock implements EditableBlock {
  readonly kind = "text";
  readonly flows = true;
  readonly open = false;
  readonly element: HTMLElement;

  constructor(
    element: HTMLElement
  ) {
    this.element = element;
  }

  get writable(): boolean {
    return MarkdownWriter.canWrite(this.element);
  }

  get empty(): boolean {
    return this.element.textContent === "" && this.element.querySelector("img") === null;
  }

  enableEditing(): void {
    fillEmptyLines(this.element);
  }

  insert(): null {
    return null;
  }

  markdown(
    original?: string
  ): string {
    return MarkdownWriter.block(this.element, original);
  }
}
