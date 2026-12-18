// Import Third-party Dependencies
import type { KeyBindingHandlers } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { ViewAngle } from "./viewAngles.ts";
import type { BlockFraming } from "./BlockFraming.ts";

export type ViewAction = "view.frame" | `view.${ViewAngle}`;

export interface ViewShortcutsOptions {
  framing: Pick<BlockFraming, "frameFocus" | "lookFrom">;
}

export function viewShortcuts(
  options: ViewShortcutsOptions
): KeyBindingHandlers<ViewAction> {
  const { framing } = options;

  return {
    "view.frame": () => framing.frameFocus(),
    "view.front": () => framing.lookFrom("front"),
    "view.back": () => framing.lookFrom("back"),
    "view.left": () => framing.lookFrom("left"),
    "view.right": () => framing.lookFrom("right"),
    "view.top": () => framing.lookFrom("top"),
    "view.bottom": () => framing.lookFrom("bottom"),
    "view.threeQuarter": () => framing.lookFrom("threeQuarter")
  };
}
