// Import Third-party Dependencies
import type { KeyBindingDefaults } from "@jolly-pixel/controls";

export const MODEL_KEY_BINDINGS = Object.freeze({
  "edit.undo": "Mod+z",
  "edit.redo": ["Mod+y", "Mod+Shift+z"],
  "edit.duplicate": "Mod+d",
  "edit.delete": ["Delete", "Backspace"],
  "edit.deselect": "Escape",
  "transform.pos": "Digit1",
  "transform.angle": "Digit2",
  "transform.size": "Digit3",
  "transform.pivot": "Digit4",
  "transform.scale": "Digit5",
  "transform.snap": "g",
  "view.frame": "f",
  "view.front": "Numpad1",
  "view.back": "Mod+Numpad1",
  "view.right": "Numpad3",
  "view.left": "Mod+Numpad3",
  "view.top": "Numpad7",
  "view.bottom": "Mod+Numpad7",
  "view.threeQuarter": "Numpad0",
  "animation.key": "k"
} as const satisfies KeyBindingDefaults<string>);

export type ModelAction = keyof typeof MODEL_KEY_BINDINGS;
export type ModelActionGroup = ModelAction extends `${infer TGroup}.${string}` ?
  TGroup :
  never;
export type ModelGroupAction<TGroup extends ModelActionGroup> = Extract<
  ModelAction,
  `${TGroup}.${string}`
>;
