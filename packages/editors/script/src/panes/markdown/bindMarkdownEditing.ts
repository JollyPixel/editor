// Import Third-party Dependencies
import {
  TextEdit,
  type ScriptDocument
} from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import {
  canEditText,
  type ScriptAccessSource
} from "../../access/ScriptAccess.ts";
import type {
  MarkdownEditEvent,
  MarkdownHistoryEvent
} from "./editing/MarkdownEditEvent.ts";
import type { MarkdownView } from "./MarkdownView.ts";

export interface MarkdownEditingOptions {
  view: MarkdownView;
  document: ScriptDocument;
  access: ScriptAccessSource;
}

export function bindMarkdownEditing(
  options: MarkdownEditingOptions
): () => void {
  const { view, document, access } = options;

  function onEdit({ edit }: MarkdownEditEvent): void {
    document.edit(new TextEdit([
      { at: edit.at, delete: edit.deleted },
      { at: edit.at, insert: edit.inserted }
    ]));
  }
  function onHistory({ step }: MarkdownHistoryEvent): void {
    if (step === "undo") {
      document.undo();
    }
    else {
      document.redo();
    }
  }

  view.markdown = document.text;
  view.editable = canEditText(access.current);
  view.addEventListener("markdown-edit", onEdit);
  view.addEventListener("markdown-history", onHistory);
  const unfollowAccess = access.subscribe("change", (grants) => {
    view.editable = canEditText(grants);
  });
  const unsubscribe = document.subscribe("change", () => {
    view.markdown = document.text;
  });

  return () => {
    unfollowAccess();
    unsubscribe();
    view.removeEventListener("markdown-edit", onEdit);
    view.removeEventListener("markdown-history", onHistory);
    view.editable = false;
  };
}
