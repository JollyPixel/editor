// Import Third-party Dependencies
import { windowToggle } from "@jolly-pixel/editor.host";
import type { ContextMenuEntry } from "@jolly-pixel/ui";

// CONSTANTS
const kToggleWindow = "toggle-window";

export class TabMenu {
  readonly entries: readonly ContextMenuEntry[];

  #toggleWindow: () => void;

  constructor(
    inWindow: boolean,
    toggleWindow: () => void
  ) {
    this.#toggleWindow = toggleWindow;
    this.entries = [
      {
        id: kToggleWindow,
        ...windowToggle(inWindow)
      }
    ];
  }

  run(
    action: string
  ): void {
    if (action === kToggleWindow) {
      this.#toggleWindow();
    }
  }
}
