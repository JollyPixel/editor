// Import Internal Dependencies
import { boundingRect } from "#src/uv/geometry/geometry.ts";
import {
  UVRegion,
  type UVGeometry,
  type UVRect,
  type UVRegionData,
  type UVSlot
} from "#src/uv/region/UVRegion.ts";
import type { SelectionRect } from "#src/types.ts";

export function stackedRegion(
  rect: UVRect,
  data: Partial<UVRegionData> = {}
): UVRegion {
  return new UVRegion({ id: "r1", color: "#f00", ...data, state: "stacked", rect } as UVRegionData);
}

export function spreadRegion(
  state: "free" | "unfolded",
  faces: Record<UVSlot, UVGeometry>,
  activeFaces?: UVSlot[]
): UVRegion {
  return new UVRegion({ id: "r1", color: "#f00", state, faces, activeFaces });
}

export function readRects(
  region: UVRegion
): Record<string, SelectionRect> {
  return Object.fromEntries(
    region.listSlots().map(({ slot, geometry }) => [`${slot}`, boundingRect(geometry)])
  );
}
