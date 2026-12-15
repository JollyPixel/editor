// Import Third-party Dependencies
import {
  BrushDisc,
  BrushShape,
  FlattenRelief,
  HeightStamp,
  RaiseRelief,
  SmoothRelief,
  TerraceRelief,
  type Relief
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type {
  SculptOptions,
  SculptSettings,
  SculptTool
} from "../../state/SculptSettings.ts";
import { stampStrength } from "../brush/model/brushRate.ts";
import type {
  BrushPress,
  BrushToolHandler
} from "../brush/model/BrushToolHandler.ts";
import {
  StampStroke,
  type BrushStrokeOptions
} from "../brush/model/StampStroke.ts";

export interface SculptToolsOptions extends BrushStrokeOptions {
  settings: Pick<SculptSettings, "options" | "update">;
}

type ReliefFactory = (
  options: Readonly<SculptOptions>,
  press: BrushPress
) => Relief;

export function sculptTools(
  options: SculptToolsOptions
): Readonly<Record<SculptTool, BrushToolHandler>> {
  function stroke(
    tool: SculptTool,
    relief: ReliefFactory
  ): BrushToolHandler["begin"] {
    return (press) => new StampStroke(options, {
      channel: "heights",
      label: "Sculpt",
      stamp: (terrain, { centre, options: current, elapsed, stamps }) => {
        const shape = new BrushShape({
          radius: current.size,
          strength: stampStrength(tool, current.strength, elapsed, stamps),
          falloff: current.falloff
        });

        return new HeightStamp(
          new BrushDisc(centre, shape),
          relief(current, press)
        ).patches(terrain);
      }
    }, press.point);
  }

  return {
    raise: {
      begin: stroke("raise", ({ size }, { lower }) => new RaiseRelief(lower ? -size : size)),
      pick: () => undefined
    },
    smooth: {
      begin: stroke("smooth", () => new SmoothRelief()),
      pick: () => undefined
    },
    terrace: {
      begin: stroke(
        "terrace",
        ({ terraceStep, terraceSharpness }) => new TerraceRelief(terraceStep, terraceSharpness)
      ),
      pick: () => undefined
    },
    flatten: {
      begin: stroke(
        "flatten",
        ({ flattenTarget, flattenHeight }, { height }) => new FlattenRelief(
          flattenTarget === "fixed" ? flattenHeight : height
        )
      ),
      pick: ({ point }) => options.settings.update({
        flattenTarget: "fixed",
        flattenHeight: Math.round(point.y * 100) / 100
      })
    }
  };
}
