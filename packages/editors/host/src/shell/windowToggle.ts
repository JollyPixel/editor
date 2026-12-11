// Import Third-party Dependencies
import type { IconName } from "@jolly-pixel/ui";

// CONSTANTS
const kOpenWindow: WindowToggle = Object.freeze({
  icon: "pop-out",
  label: "Open in new window"
});
const kMoveBack: WindowToggle = Object.freeze({
  icon: "pop-in",
  label: "Move back to the studio"
});

export interface WindowToggle {
  readonly icon: IconName;
  readonly label: string;
}

export function windowToggle(
  inWindow: boolean
): WindowToggle {
  return inWindow ? kMoveBack : kOpenWindow;
}
