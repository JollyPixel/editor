// Import Third-party Dependencies
import {
  KeyChord,
  type KeyChordEvent,
  type KeyChordPlatformOptions
} from "@jolly-pixel/controls";

// CONSTANTS
const kWindowChord = KeyChord.parse("Mod+Shift+KeyO");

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
