export class MarkdownSelectEvent extends Event {
  static readonly type = "markdown-select";

  readonly anchor: number;
  readonly head: number;

  constructor(
    anchor: number,
    head: number
  ) {
    super(MarkdownSelectEvent.type);
    this.anchor = anchor;
    this.head = head;
  }
}

declare global {
  interface HTMLElementEventMap {
    "markdown-select": MarkdownSelectEvent;
  }
}
