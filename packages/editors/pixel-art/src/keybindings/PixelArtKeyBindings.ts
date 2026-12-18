// Import Third-party Dependencies
import type { KeyBindingDefaults } from "@jolly-pixel/controls";

export const PIXEL_ART_KEY_BINDINGS = Object.freeze({
  toolMove: "p",
  toolPaint: "b",
  toolPickColor: "i",
  toolErase: "e",
  toolFill: "g",
  toolSelect: "m",
  toolUv: "u",
  selectAll: "Mod+a",
  copy: "Mod+c",
  paste: "Mod+v",
  undo: "Mod+z",
  redo: ["Mod+y", "Mod+Shift+z"],
  delete: "Delete",
  rotate: "r",
  rotateCounterClockwise: "Shift+r",
  flipHorizontal: "h",
  flipVertical: "v",
  previousPaletteColor: "BracketLeft",
  nextPaletteColor: "BracketRight"
} as const satisfies KeyBindingDefaults<string>);

export type PixelArtAction = keyof typeof PIXEL_ART_KEY_BINDINGS;
