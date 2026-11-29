// Import Third-party Dependencies
import type { ContextMenuEntry } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { EditorTabs } from "./EditorTabs.ts";

// CONSTANTS
const kMoveToWindow = "move-to-window";
const kMoveBack = "move-back";

export type TabMenuTabs = Pick<
  EditorTabs,
  "inWindow" | "isUnsaved" | "moveToWindow" | "moveBack"
>;

export type TabActionOutcome = "done" | "window-blocked";

export class TabMenu {
  readonly entries: readonly ContextMenuEntry[];

  #tabs: TabMenuTabs;
  #id: string;

  constructor(
    tabs: TabMenuTabs,
    id: string
  ) {
    this.#tabs = tabs;
    this.#id = id;
    this.entries = tabs.inWindow(id) ?
      [
        {
          id: kMoveBack,
          label: "Move back to tab"
        }
      ] :
      [
        {
          id: kMoveToWindow,
          label: "Move to new window",
          disabled: tabs.isUnsaved(id)
        }
      ];
  }

  run(
    action: string
  ): TabActionOutcome {
    if (action === kMoveToWindow && !this.#tabs.moveToWindow(this.#id)) {
      return "window-blocked";
    }
    if (action === kMoveBack) {
      this.#tabs.moveBack(this.#id);
    }

    return "done";
  }
}
