// Import Third-party Dependencies
import {
  PeerFollow,
  PeerMirror
} from "@jolly-pixel/editor.host";
import type { Room } from "@jolly-pixel/network/client";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  CODE_SCROLL_EVENT,
  type ScriptCode
} from "../panes/code/ScriptCode.ts";

// CONSTANTS
const kViewSchema = z.object({
  line: z.int().check(z.nonnegative()),
  column: z.int().check(z.nonnegative())
});

export type ScriptViewState = z.output<typeof kViewSchema>;

export interface MirrorViewOptions {
  room: Room;
  code: Pick<ScriptCode, "codeScroll" | "adoptScroll" | "addEventListener" | "removeEventListener">;
}

export function mirrorView(
  options: MirrorViewOptions
): () => void {
  const { room, code } = options;

  const mirror = new PeerMirror<ScriptViewState>({
    room,
    decode: kViewSchema,
    local: {
      read: () => code.codeScroll,
      subscribe: (listener) => {
        code.addEventListener(CODE_SCROLL_EVENT, listener);

        return () => code.removeEventListener(CODE_SCROLL_EVENT, listener);
      }
    },
    adopt: (state) => code.adoptScroll(state),
    release: () => undefined
  });
  PeerFollow.page.mirrors = true;

  return () => {
    PeerFollow.page.mirrors = false;
    mirror.dispose();
  };
}
