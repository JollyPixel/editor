// Import Third-party Dependencies
import { PeerMirror } from "@jolly-pixel/editor.host";
import type { Room } from "@jolly-pixel/network/client";
import * as z from "zod/mini";

// Import Internal Dependencies
import { ArticleScroll } from "../panes/markdown/ArticleScroll.ts";
import type { MarkdownView } from "../panes/markdown/MarkdownView.ts";

// CONSTANTS
const kPresenceKey = "article";
const kShareDelayMs = 50;
const kViewSchema = z.object({
  mode: z.enum(["visual", "source"]),
  block: z.int().check(z.nonnegative()),
  offset: z.number().check(z.lte(1))
});

export type ArticleViewState = z.output<typeof kViewSchema>;
export type ArticleMode = ArticleViewState["mode"];

export interface ArticlePane {
  readonly mode: ArticleMode;
  preview(
    mode: ArticleMode | null
  ): void;
  subscribe(
    event: "change",
    listener: () => void
  ): () => void;
}

export interface MirrorArticleOptions {
  room: Room;
  pane: ArticlePane;
  view: Pick<MarkdownView, "articleScroll" | "addEventListener" | "removeEventListener">;
}

export function mirrorArticle(
  options: MirrorArticleOptions
): () => void {
  const { room, pane, view } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const mirror = new PeerMirror<ArticleViewState>({
    room,
    key: kPresenceKey,
    decode: kViewSchema,
    local: {
      read: () => {
        return {
          mode: pane.mode,
          ...view.articleScroll.toJSON()
        };
      },
      subscribe: (listener) => {
        function share(): void {
          timer ??= setTimeout(() => {
            timer = null;
            listener();
          }, kShareDelayMs);
        }

        view.addEventListener("scroll", share);
        const unsubscribe = pane.subscribe("change", share);

        return () => {
          view.removeEventListener("scroll", share);
          unsubscribe();
        };
      }
    },
    adopt: (state) => {
      pane.preview(state.mode);
      view.articleScroll = new ArticleScroll(state.block, state.offset);
    },
    release: () => pane.preview(null)
  });

  return () => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    mirror.dispose();
  };
}
