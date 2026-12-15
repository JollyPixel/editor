// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  readDetail,
  type JollyChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button-group";

// Import Internal Dependencies
import {
  canEditText,
  type ScriptAccessSource
} from "../../access/ScriptAccess.ts";
import { MARKDOWN_PREFERENCES } from "../../preferences.ts";
import { bindMarkdownEditing } from "./bindMarkdownEditing.ts";
import type { MarkdownView } from "./MarkdownView.ts";
import "./MarkdownView.ts";

export interface MarkdownPaneOptions {
  document: ScriptDocument;
  code: HTMLElement;
  access: ScriptAccessSource;
  preferences: Preferences;
}

type MarkdownMode = (typeof MARKDOWN_PREFERENCES.fields.mode.options)[number]["value"];

// CONSTANTS
const kRenderDelayMs = 150;

export function bindMarkdownPane(
  options: MarkdownPaneOptions
): () => void {
  const { document, code, access, preferences } = options;
  const found = window.document.querySelector("jolly-markdown");
  if (found === null) {
    throw new Error("bindMarkdownPane: the page is missing a Markdown pane.");
  }
  const view: MarkdownView = found;

  const toggle = window.document.createElement("jolly-button-group");
  toggle.slot = "view";
  toggle.setAttribute("aria-label", "Markdown view");
  toggle.options = [...MARKDOWN_PREFERENCES.fields.mode.options];
  toggle.addEventListener("jolly-change", (event) => {
    const detail = readDetail<JollyChangeDetail<MarkdownMode>>(event);
    if (detail !== null) {
      preferences.update(MARKDOWN_PREFERENCES, { mode: detail.value });
    }
  });
  window.document.querySelector("jolly-editor-toolbar")?.append(toggle);

  let shown: MarkdownMode | null = null;
  let release: (() => void) | null = null;
  function show(): void {
    const editable = canEditText(access.current);
    const mode = editable ? preferences.values(MARKDOWN_PREFERENCES).mode : "visual";
    toggle.hidden = !editable;
    if (mode === shown) {
      return;
    }

    shown = mode;
    release?.();
    toggle.value = mode;
    code.hidden = mode === "visual";
    view.hidden = false;
    view.toggleAttribute("data-visual", mode === "visual");
    if (mode === "visual") {
      release = bindMarkdownEditing({ view, document, access });

      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    view.markdown = document.text;
    const unsubscribe = document.subscribe("change", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        view.markdown = document.text;
      }, kRenderDelayMs);
    });
    release = () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }

  show();
  const unwatch = preferences.watch(MARKDOWN_PREFERENCES, show);
  const unfollowAccess = access.subscribe("change", show);

  return () => {
    unwatch();
    unfollowAccess();
    release?.();
    toggle.remove();
    view.hidden = true;
    view.removeAttribute("data-visual");
    code.hidden = false;
  };
}
