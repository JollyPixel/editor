// Import Third-party Dependencies
import type { KeyBindingHandlers } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { TransformTool } from "./TransformTool.ts";
import type { TransformSnapping } from "./snapping/TransformSnapping.ts";
import type { ModelGroupAction } from "../../keybindings/modelActions.ts";

export interface TransformShortcutsOptions {
  tool: Pick<TransformTool, "mode">;
  snapping: Pick<TransformSnapping, "toggle">;
}

export function transformShortcuts(
  options: TransformShortcutsOptions
): KeyBindingHandlers<ModelGroupAction<"transform">> {
  const { tool, snapping } = options;

  return {
    "transform.pos": () => {
      tool.mode = "pos";
    },
    "transform.angle": () => {
      tool.mode = "angle";
    },
    "transform.size": () => {
      tool.mode = "size";
    },
    "transform.pivot": () => {
      tool.mode = "pivot";
    },
    "transform.scale": () => {
      tool.mode = "scale";
    },
    "transform.snap": () => snapping.toggle()
  };
}
