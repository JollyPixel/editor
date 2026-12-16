// CONSTANTS
export const REGION_LAYOUTS = ["off", "world", "x", "y", "z", "xy", "xz", "yz", "xyz"] as const;

export type RegionLayout = typeof REGION_LAYOUTS[number];

export function regionLayout(
  value: unknown
): RegionLayout | undefined {
  return REGION_LAYOUTS.find((layout) => layout === value);
}
