// Import Third-party Dependencies
import {
  REGION_LAYOUTS,
  type RegionLayout
} from "@jolly-pixel/voxel.renderer/regions";

// CONSTANTS
export const REGION_LAYOUT_LABELS: Readonly<Record<RegionLayout, string>> = {
  off: "Per chunk",
  world: "2 × 2 × 2 · World origin",
  y: "2 × 2 × 2 · Center on ground plane",
  xyz: "2 × 2 × 2 · Center all axes",
  x: "2 × 2 × 2 · Center X",
  z: "2 × 2 × 2 · Center Z",
  xy: "2 × 2 × 2 · Center X and Y",
  xz: "2 × 2 × 2 · Center X and Z",
  yz: "2 × 2 × 2 · Center Y and Z"
};
export const REGION_LAYOUT_OPTIONS = REGION_LAYOUTS.map((value) => {
  return {
    value,
    label: REGION_LAYOUT_LABELS[value]
  };
});
