// Import Third-party Dependencies
import {
  isApplePlatform,
  KeyBindings,
  KeyBindingSettings,
  type KeyCode
} from "@jolly-pixel/controls";

// Import Internal Dependencies
import {
  MAP_KEY_BINDINGS,
  type MapAction
} from "../../src/keybindings/mapActions.ts";

// CONSTANTS
export const MOD: KeyboardEventInit = isApplePlatform() ?
  { metaKey: true } :
  { ctrlKey: true };

export function defaultKeyBindings(): KeyBindingSettings<MapAction> {
  return new KeyBindingSettings({ defaults: MAP_KEY_BINDINGS });
}

export class ShortcutSession extends KeyBindings {
  readonly settings = defaultKeyBindings();

  press(
    code: KeyCode,
    init: KeyboardEventInit = {}
  ): boolean {
    return this.dispatch(new KeyboardEvent("keydown", {
      code,
      key: code.startsWith("Key") ? code.slice(3).toLowerCase() : code,
      cancelable: true,
      ...init
    }));
  }
}
