// Import Third-party Dependencies
import {
  TextEdit,
  type ScriptChange,
  type ScriptDocument
} from "@jolly-pixel/asset.script/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  canEditText,
  type ScriptAccessSource
} from "../../access/ScriptAccess.ts";
import { changedSpan } from "../../text/changedSpan.ts";
import type {
  KeyCommand,
  KeyEdit
} from "../../text/EditingKeys.ts";
import type { HistoryStep } from "../../text/historyStep.ts";
import { ScriptCaret } from "../../text/ScriptCaret.ts";
import { TextLines } from "../../text/TextLines.ts";

export interface ScriptFieldElements {
  textarea(): HTMLTextAreaElement | null;
  scroller(): Element | null;
}

export interface ScriptFieldOptions {
  document: ScriptDocument;
  access: ScriptAccessSource;
}

export type ScriptFieldEvents = {
  textChange: (origin: ScriptChange["origin"]) => void;
  formatChange: () => void;
  rightsChange: () => void;
  edited: () => void;
};

export class ScriptField extends Emitter<ScriptFieldEvents> {
  #elements: ScriptFieldElements;
  #document: ScriptDocument | null = null;
  #lines = new TextLines("");
  #readOnly = true;
  #release: Array<() => void> = [];

  constructor(
    elements: ScriptFieldElements
  ) {
    super();
    this.#elements = elements;
  }

  get lines(): TextLines {
    return this.#lines;
  }

  get readOnly(): boolean {
    return this.#readOnly;
  }

  get caret(): ScriptCaret | null {
    const textarea = this.#elements.textarea();

    return textarea === null ? null : ScriptCaret.from(textarea);
  }

  get insertionPoint(): number | null {
    const { caret } = this;

    return caret !== null && caret.collapsed && this.#writable !== null ? caret.head : null;
  }

  attach(
    options: ScriptFieldOptions
  ): () => void {
    this.#detach();
    const { document, access } = options;
    this.#document = document;
    this.#readOnly = !canEditText(access.current);
    this.#lines = new TextLines(document.text, document.format);
    this.#release = [
      document.subscribe("change", (change) => this.#follow(document, change)),
      document.subscribe("formatChange", (format) => {
        this.#lines = new TextLines(this.#lines.text, format);
        this.emit("formatChange");
      }),
      access.subscribe("change", (grants) => {
        this.#readOnly = !canEditText(grants);
        this.emit("rightsChange");
      })
    ];
    this.place(ScriptCaret.collapsed(0));

    return () => this.#detach();
  }

  place(
    caret: ScriptCaret
  ): void {
    const textarea = this.#elements.textarea();
    if (textarea === null) {
      return;
    }

    const text = this.#document?.text ?? "";
    if (textarea.value !== text) {
      this.#replaceText(textarea, text);
    }
    caret.selectIn(textarea);
  }

  input(): boolean {
    const textarea = this.#elements.textarea();
    if (textarea === null || this.#document === null) {
      return false;
    }

    const document = this.#writable;
    if (document === null) {
      this.place(ScriptCaret.collapsed(textarea.selectionStart).clamp(this.#lines.text.length));

      return false;
    }

    const edit = TextEdit.between(document.text, textarea.value, textarea.selectionEnd);
    if (edit.empty) {
      return false;
    }
    document.edit(edit);
    this.emit("edited");

    return true;
  }

  apply(
    { edit, caret }: KeyEdit
  ): boolean {
    const document = this.#writable;
    if (document === null) {
      return false;
    }

    document.edit(edit);
    this.place(caret);
    this.emit("edited");

    return true;
  }

  press(
    command: KeyCommand
  ): boolean {
    const { caret } = this;
    if (caret === null || this.#writable === null) {
      return false;
    }
    const keyEdit = command(this.#lines, caret);

    return keyEdit !== null && this.apply(keyEdit);
  }

  travel(
    step: HistoryStep
  ): void {
    if (this.#writable?.[step]() === true) {
      this.emit("edited");
    }
  }

  get #writable(): ScriptDocument | null {
    return this.#readOnly ? null : this.#document;
  }

  #follow(
    document: ScriptDocument,
    change: ScriptChange
  ): void {
    this.#lines = new TextLines(document.text, document.format);
    const { caret } = this;
    if (change.origin !== "input" && caret !== null) {
      this.place(this.#caretAfter(change, caret));
    }
    this.emit("textChange", change.origin);
  }

  #caretAfter(
    { edit, origin }: ScriptChange,
    caret: ScriptCaret
  ): ScriptCaret {
    if (origin === "load") {
      return caret.clamp(this.#lines.text.length);
    }
    const last = edit.changes.at(-1);
    if (origin !== "history" || last === undefined) {
      return caret.follow(edit);
    }

    return ScriptCaret.collapsed(last.at + ("insert" in last ? last.insert.length : 0));
  }

  #replaceText(
    textarea: HTMLTextAreaElement,
    text: string
  ): void {
    const scroller = this.#elements.scroller();
    const top = scroller?.scrollTop ?? 0;
    const left = scroller?.scrollLeft ?? 0;
    const root = textarea.getRootNode();
    if (root instanceof ShadowRoot && root.activeElement === textarea) {
      const { start, beforeEnd, afterEnd } = changedSpan(textarea.value, text);
      textarea.setSelectionRange(start, beforeEnd);
      textarea.ownerDocument.execCommand("insertText", false, text.slice(start, afterEnd));
    }
    if (textarea.value !== text) {
      textarea.value = text;
    }
    scroller?.scrollTo(left, top);
  }

  #detach(): void {
    for (const release of this.#release.splice(0)) {
      release();
    }
    this.#document = null;
  }
}
