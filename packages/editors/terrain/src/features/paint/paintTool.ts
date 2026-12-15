// Import Third-party Dependencies
import type {
  TerrainDocument,
  TerrainPreview
} from "@jolly-pixel/asset.terrain/client";
import {
  BrushDisc,
  BrushShape,
  CHUNK_SAMPLES,
  ChunkCoord,
  PaintStamp,
  SPLAT_TEXELS
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { MaterialSelection } from "../../state/MaterialSelection.ts";
import { stampStrength } from "../brush/model/brushRate.ts";
import type { BrushToolHandler } from "../brush/model/BrushToolHandler.ts";
import {
  StampStroke,
  type BrushStrokeOptions
} from "../brush/model/StampStroke.ts";

// CONSTANTS
const kTexelsPerMetre = SPLAT_TEXELS / CHUNK_SAMPLES;

export interface PaintToolOptions extends BrushStrokeOptions {
  document: Pick<TerrainDocument, "materials">;
  preview: Pick<TerrainPreview, "terrain" | "beginStroke">;
  selection: Pick<MaterialSelection, "selected" | "select">;
}

export function paintTool(
  options: PaintToolOptions
): BrushToolHandler {
  const { document, preview, selection } = options;

  return {
    begin: ({ point, lower }) => {
      const material = selection.selected === null ?
        undefined :
        document.materials.material(selection.selected);

      if (lower || material === undefined) {
        return null;
      }

      return new StampStroke(options, {
        channel: "splat",
        label: "Paint",
        stamp: (terrain, { centre, options: { size, falloff, paintStrength }, elapsed, stamps }) => {
          const shape = new BrushShape({
            radius: size,
            strength: stampStrength("paint", paintStrength, elapsed, stamps),
            falloff
          });

          return new PaintStamp(new BrushDisc(centre, shape), material.slot).patches(terrain);
        }
      }, point);
    },
    pick: ({ point }) => {
      const chunk = preview.terrain.chunk(ChunkCoord.containing(point.x, point.z));
      if (chunk === undefined) {
        return;
      }

      const origin = chunk.coord.originSample;
      const texelX = Math.min(Math.floor((point.x - origin.x) * kTexelsPerMetre), SPLAT_TEXELS - 1);
      const texelZ = Math.min(Math.floor((point.z - origin.z) * kTexelsPerMetre), SPLAT_TEXELS - 1);
      const material = document.materials.materialAt(chunk.splat.dominantSlot(texelX, texelZ));
      if (material !== undefined) {
        selection.select(material.id);
      }
    }
  };
}
