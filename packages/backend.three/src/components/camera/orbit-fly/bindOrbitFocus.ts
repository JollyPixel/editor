// Import Third-party Dependencies
import type { KeyBindings } from "@jolly-pixel/controls";

// Import Internal Dependencies
import type { OrbitFlyControls } from "./OrbitFlyControls.ts";

export type OrbitFocusControls = Pick<
  OrbitFlyControls,
  | "isOrbiting"
  | "exitOrbitFocus"
>;

export function bindOrbitFocus(
  controls: OrbitFocusControls,
  keyboard: Pick<KeyBindings, "bind">
): () => void {
  return keyboard.bind("Escape", () => {
    if (!controls.isOrbiting) {
      return false;
    }
    controls.exitOrbitFocus();

    return true;
  });
}
