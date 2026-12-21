// Import Third-party Dependencies
import type { ScriptDocument } from "@jolly-pixel/asset.script/client";
import type { Room } from "@jolly-pixel/network/client";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  readDetail,
  type JollyChangeDetail
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button-group";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  canEditText,
  type ScriptAccessSource
} from "../../access/ScriptAccess.ts";
import { mirrorArticle } from "../../collaboration/mirrorArticle.ts";
import type { PeerReveal } from "../../collaboration/PeerReveal.ts";
import type { ScriptCollaboration } from "../../collaboration/ScriptCollaboration.ts";
import { shareArticleCarets } from "../../collaboration/shareArticleCarets.ts";
import { MARKDOWN_PREFERENCES } from "../../preferences.ts";
import { SettledEdits } from "../../text/SettledEdits.ts";
import { bindMarkdownEditing } from "./bindMarkdownEditing.ts";
import type { MarkdownView } from "./MarkdownView.ts";
import "./MarkdownView.ts";

export interface MarkdownPaneOptions {
  document: ScriptDocument;
  code: HTMLElement;
  access: ScriptAccessSource;
  preferences: Preferences;
  room: Room;
  collaboration: ScriptCollaboration;
  peerReveal: PeerReveal;
}

type MarkdownMode = (typeof MARKDOWN_PREFERENCES.fields.mode.options)[number]["value"];

type MarkdownPaneEvents = {
  change: () => void;
};

// CONSTANTS
const kRenderDelayMs = 150;

export function bindMarkdownPane(
  options: MarkdownPaneOptions
): () => void {
  const { document, code, access, preferences, room, collaboration, peerReveal } = options;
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

  const modes = new Emitter<MarkdownPaneEvents>();
  let previewed: MarkdownMode | null = null;
  function wantedMode(): MarkdownMode {
    return canEditText(access.current) ?
      previewed ?? preferences.values(MARKDOWN_PREFERENCES).mode :
      "visual";
  }
  function enter(
    mode: MarkdownMode
  ): () => void {
    toggle.value = mode;
    code.hidden = mode === "visual";
    view.hidden = false;
    view.toggleAttribute("data-visual", mode === "visual");
    if (mode === "visual") {
      const unbind = bindMarkdownEditing({ view, document, access });
      const unshare = shareArticleCarets({
        view,
        collaboration,
        peerReveal
      });

      return () => {
        unshare();
        unbind();
      };
    }

    view.markdown = document.text;
    const edits = new SettledEdits(document, kRenderDelayMs, () => {
      view.markdown = document.text;
    });

    return () => edits.dispose();
  }

  toggle.hidden = !canEditText(access.current);
  let shown = wantedMode();
  let release = enter(shown);
  function show(): void {
    toggle.hidden = !canEditText(access.current);
    const mode = wantedMode();
    if (mode === shown) {
      return;
    }

    shown = mode;
    release();
    release = enter(mode);
    modes.emit("change");
  }

  const unwatch = preferences.watch(MARKDOWN_PREFERENCES, show);
  const unfollowAccess = access.subscribe("change", show);
  const unmirror = mirrorArticle({
    room,
    view,
    pane: {
      get mode() {
        return shown;
      },
      preview(mode) {
        previewed = mode;
        show();
      },
      subscribe: (event, listener) => modes.subscribe(event, listener)
    }
  });

  return () => {
    unmirror();
    unwatch();
    unfollowAccess();
    release();
    toggle.remove();
    view.hidden = true;
    view.removeAttribute("data-visual");
    code.hidden = false;
  };
}
