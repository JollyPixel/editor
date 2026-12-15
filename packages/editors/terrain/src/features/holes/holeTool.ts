// Import Third-party Dependencies
import { HoleStamp } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { BrushToolHandler } from "../brush/model/BrushToolHandler.ts";
import {
  StampStroke,
  type BrushStrokeOptions
} from "../brush/model/StampStroke.ts";

export function holeTool(
  options: BrushStrokeOptions
): BrushToolHandler {
  return {
    hitsHoles: true,
    begin: ({ point, lower }) => (lower ?
      null :
      new StampStroke(options, {
        channel: "holes",
        label: "Edit holes",
        stamp: (terrain, { centre, options: { size, holeMode }, inverted }) => new HoleStamp(
          centre,
          size,
          (holeMode === "cut") === inverted ? "fill" : "cut"
        ).patches(terrain)
      }, point))
  };
}
