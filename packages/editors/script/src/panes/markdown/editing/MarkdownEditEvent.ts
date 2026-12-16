// Import Internal Dependencies
import type { HistoryStep } from "../../../text/historyStep.ts";
import type { MarkdownEdit } from "../blocks/MarkdownEdit.ts";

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

  readonly step: HistoryStep;

  constructor(
    step: HistoryStep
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
