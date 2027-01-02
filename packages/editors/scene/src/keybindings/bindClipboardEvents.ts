// Import Third-party Dependencies
import { isEditableTarget } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { SceneClipboard } from "../editing/SceneClipboard.ts";

// CONSTANTS
const kTextType = "text/plain";

export function bindClipboardEvents(
  target: Pick<Window, "addEventListener">,
  clipboard: Pick<SceneClipboard, "copy" | "paste">
): () => void {
  const listening = new AbortController();
  const { signal } = listening;

  target.addEventListener("copy", (event) => {
    if (event.defaultPrevented || event.clipboardData === null || isEditableTarget(event)) {
      return;
    }

    const selectsText = document.getSelection()?.isCollapsed === false;
    const text = selectsText ? null : clipboard.copy();
    if (text !== null) {
      event.clipboardData.setData(kTextType, text);
      event.preventDefault();
    }
  }, { signal });
  target.addEventListener("paste", (event) => {
    if (event.defaultPrevented || event.clipboardData === null || isEditableTarget(event)) {
      return;
    }

    if (clipboard.paste(event.clipboardData.getData(kTextType))) {
      event.preventDefault();
    }
  }, { signal });

  return () => listening.abort();
}
