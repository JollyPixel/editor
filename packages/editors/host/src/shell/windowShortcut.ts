// Import Third-party Dependencies
import {
  KeyChord,
  type KeyChordEvent,
  type KeyChordPlatformOptions
} from "@jolly-pixel/controls";
import type { IconName } from "@jolly-pixel/ui";

// CONSTANTS
const kWindowChord = KeyChord.parse("Mod+Shift+KeyO");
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

export function isWindowShortcut(
  event: KeyChordEvent,
  options: KeyChordPlatformOptions = {}
): boolean {
  return kWindowChord.matches(event, options);
}

export function windowShortcutLabel(
  options: KeyChordPlatformOptions = {}
): string {
  return kWindowChord.format(options);
}

export function forwardWindowShortcut(
  toggle: () => void
): () => void {
  const listening = new AbortController();
  window.addEventListener("keydown", (event) => {
    if (isWindowShortcut(event)) {
      event.preventDefault();
      toggle();
    }
  }, { capture: true, signal: listening.signal });

  return () => listening.abort();
}
