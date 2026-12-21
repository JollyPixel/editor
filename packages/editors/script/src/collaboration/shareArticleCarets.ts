// Import Internal Dependencies
import type { MarkdownSelectEvent } from "../panes/markdown/editing/MarkdownSelectEvent.ts";
import type { MarkdownView } from "../panes/markdown/MarkdownView.ts";
import { ScriptCaret } from "../text/ScriptCaret.ts";
import type { PeerReveal } from "./PeerReveal.ts";
import type {
  PeerCaret,
  ScriptCollaboration
} from "./ScriptCollaboration.ts";

export interface ShareArticleCaretsOptions {
  view: Pick<MarkdownView, "marks" | "revealSource" | "addEventListener" | "removeEventListener">;
  collaboration: Pick<ScriptCollaboration, "carets" | "publish" | "subscribe">;
  peerReveal: PeerReveal;
}

export function shareArticleCarets(
  options: ShareArticleCaretsOptions
): () => void {
  const { view, collaboration, peerReveal } = options;

  function show(
    carets: readonly PeerCaret[]
  ): void {
    view.marks = carets.map(({ peer, caret }) => {
      return {
        label: peer.displayName,
        color: peer.color,
        ...caret.toJSON()
      };
    });
  }
  function onSelect({ anchor, head }: MarkdownSelectEvent): void {
    collaboration.publish(new ScriptCaret(anchor, head));
  }

  show(collaboration.carets);
  const unsubscribe = collaboration.subscribe("caretsChange", show);
  view.addEventListener("markdown-select", onSelect);
  const unreveal = peerReveal.through((clientId) => {
    const shown = collaboration.carets.find(({ peer }) => peer.clientId === clientId);
    if (shown !== undefined) {
      view.revealSource(shown.caret.head);
    }
  });

  return () => {
    unreveal();
    unsubscribe();
    view.removeEventListener("markdown-select", onSelect);
    view.marks = [];
  };
}
