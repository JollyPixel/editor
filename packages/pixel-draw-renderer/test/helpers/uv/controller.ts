// Import Internal Dependencies
import { TextureGrid } from "#src/grid/TextureGrid.ts";
import type {
  UVLivePreview,
  UVRegionLayer
} from "#src/rendering/overlays/UVRegions.ts";
import {
  UVController,
  type UVControllerOptions
} from "#src/tools/uv/UVController.ts";
import type { UVSlot } from "#src/uv/region/UVRegion.ts";
import type { SelectionRect } from "#src/types.ts";
import { makeUvMap } from "./map.ts";
import { makeViewport } from "../overlay.ts";

export function createUvController(
  options: Partial<UVControllerOptions> = {},
  size = 32
) {
  const map = makeUvMap({ x: size, y: size });
  map.showAll = true;
  const previews: (UVLivePreview | null)[] = [];
  const peerDragged = new Set<string>();
  const overlay: Partial<UVRegionLayer> = {
    isPeerDragging: (id) => peerDragged.has(id),
    showLivePreview: (preview) => {
      previews.push(preview);
    }
  };
  const grid = new TextureGrid();
  const controller = new UVController({
    uvMap: map,
    overlay: overlay as UVRegionLayer,
    viewport: makeViewport(1),
    grid,
    ...options
  });

  return {
    map,
    grid,
    controller,
    previews,
    peerDragged,
    drag(
      ...points: [number, number][]
    ): void {
      const [[x, y], ...moves] = points;
      controller.handleStart({ x, y });
      for (const [moveX, moveY] of moves) {
        controller.handleMove({ x: moveX, y: moveY });
      }
    },
    click(
      x: number,
      y: number
    ): void {
      controller.handleStart({ x, y });
      controller.handleEnd();
    },
    previewed(): SelectionRect[] | undefined {
      return previews.at(-1)?.regions.map((region) => region.bounds);
    },
    rect(
      id: string,
      slot: UVSlot = "front"
    ): SelectionRect | undefined {
      return map.get(id)?.slotRect(slot);
    }
  };
}
