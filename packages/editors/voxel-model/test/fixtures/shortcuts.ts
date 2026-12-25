// Import Third-party Dependencies
import {
  KeyBindingSettings,
  KeyboardLayoutStore,
  ShortcutLabels
} from "@jolly-pixel/controls";

// Import Internal Dependencies
import {
  MODEL_KEY_BINDINGS,
  type ModelAction
} from "../../src/keybindings/modelActions.ts";

export function modelShortcutLabels(
  keyBindings = new KeyBindingSettings({ defaults: MODEL_KEY_BINDINGS })
): ShortcutLabels<ModelAction> {
  return new ShortcutLabels(new KeyboardLayoutStore(), keyBindings);
}
