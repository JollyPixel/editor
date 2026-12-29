// Import Third-party Dependencies
import type { Room } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import type { PeerFollow } from "./PeerFollow.ts";
import { PeerMirror } from "./PeerMirror.ts";

// CONSTANTS
const kPresenceKey = "panes";
const kLayoutSelector = "jolly-dock-layout";
const kLayoutChange = "jolly-layout-change";
const kMaxPanes = 64;
const kMaxKeyLength = 64;

export interface MirroredLayout extends Pick<
  EventTarget,
  | "addEventListener"
  | "removeEventListener"
> {
  activePanes(): string[];
  previewPanes(
    panes: Iterable<string>
  ): void;
  showPane(
    pane: string
  ): void;
}

export interface PaneMirrorOptions {
  room: Room;
  /**
   * @default the page's `jolly-dock-layout`
   */
  layout?: MirroredLayout | null;
  follow?: PeerFollow;
}

export function mirrorPanes(
  options: PaneMirrorOptions
): () => void {
  const {
    room,
    layout = document.querySelector(kLayoutSelector),
    follow
  } = options;
  if (layout === null) {
    return () => undefined;
  }

  const mirror = new PeerMirror<string[]>({
    room,
    follow,
    key: kPresenceKey,
    decode: (value) => {
      const usable = Array.isArray(value) &&
        value.length <= kMaxPanes &&
        value.every((pane) => typeof pane === "string" && pane.length <= kMaxKeyLength);

      return usable ? value : undefined;
    },
    local: {
      read: () => layout.activePanes(),
      subscribe: (listener) => {
        layout.addEventListener(kLayoutChange, listener);

        return () => layout.removeEventListener(kLayoutChange, listener);
      }
    },
    adopt: (panes) => layout.previewPanes(panes),
    release: (own) => {
      for (const pane of own) {
        layout.showPane(pane);
      }
    }
  });

  return () => mirror.dispose();
}
