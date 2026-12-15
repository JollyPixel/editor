// Import Internal Dependencies
import type { MarkdownEdit } from "./MarkdownEdit.ts";

export type MarkdownHistoryStep = "undo" | "redo";

export class MarkdownEditEvent extends Event {
  static readonly type = "markdown-edit";

  readonly edit: MarkdownEdit;

  constructor(
    edit: MarkdownEdit
  ) {
    super(MarkdownEditEvent.type);
    this.edit = edit;
  }
}

export class MarkdownHistoryEvent extends Event {
  static readonly type = "markdown-history";

  readonly step: MarkdownHistoryStep;

  constructor(
    step: MarkdownHistoryStep
  ) {
    super(MarkdownHistoryEvent.type);
    this.step = step;
  }
}

declare global {
  interface HTMLElementEventMap {
    "markdown-edit": MarkdownEditEvent;
    "markdown-history": MarkdownHistoryEvent;
  }
}
