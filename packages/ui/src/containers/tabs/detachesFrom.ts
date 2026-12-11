// Import Internal Dependencies
import type { TabsOrientation } from "./Tabs.ts";

// CONSTANTS
export const TAB_DETACH_DISTANCE = 40;

export type StripBounds = Pick<DOMRectReadOnly, "top" | "right" | "bottom" | "left">;

export function detachesFrom(
  strip: StripBounds,
  clientX: number,
  clientY: number,
  orientation: TabsOrientation
): boolean {
  const [position, start, end] = orientation === "horizontal" ?
    [clientY, strip.top, strip.bottom] :
    [clientX, strip.left, strip.right];

  return position < start - TAB_DETACH_DISTANCE ||
    position > end + TAB_DETACH_DISTANCE;
}
