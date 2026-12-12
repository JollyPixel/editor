// Import Third-party Dependencies
import {
  KeyChord,
  type KeyChordEvent,
  type KeyChordPlatformOptions
} from "@jolly-pixel/controls";

// CONSTANTS
const kProfilerChord = KeyChord.parse("Mod+Shift+KeyP");

export function isProfilerShortcut(
  event: KeyChordEvent,
  options: KeyChordPlatformOptions = {}
): boolean {
  return kProfilerChord.matches(event, options);
}

export function profilerShortcutLabel(
  options: KeyChordPlatformOptions = {}
): string {
  return kProfilerChord.format(options);
}

export function listenProfilerShortcut(
  toggle: () => void
): () => void {
  const listening = new AbortController();
  window.addEventListener("keydown", (event) => {
    if (!event.repeat && isProfilerShortcut(event)) {
      event.preventDefault();
      toggle();
    }
  }, { capture: true, signal: listening.signal });

  return () => listening.abort();
}
