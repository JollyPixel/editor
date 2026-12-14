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

export function modelShortcutLabels(): ShortcutLabels<ModelAction> {
  return new ShortcutLabels(
    new KeyboardLayoutStore(),
    new KeyBindingSettings({
      defaults: MODEL_KEY_BINDINGS
    })
  );
}
