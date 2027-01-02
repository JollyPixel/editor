// Import Third-party Dependencies
import type { KeyBindingDefaults } from "@jolly-pixel/controls";

export const CODE_KEY_BINDINGS = Object.freeze({
  "line.comment": ["Mod+Slash", "Mod+NumpadDivide"],
  "line.moveUp": "Alt+ArrowUp",
  "line.moveDown": "Alt+ArrowDown",
  "line.duplicate": ["Mod+d", "Shift+Alt+ArrowDown"],
  "line.delete": "Mod+Shift+k",
  "search.find": "Mod+f",
  "search.replace": ["Mod+h", "Mod+Alt+f"],
  "search.next": "F3",
  "search.previous": "Shift+F3",
  "search.line": "Mod+g"
} as const satisfies KeyBindingDefaults<string>);

export type CodeAction = keyof typeof CODE_KEY_BINDINGS;
