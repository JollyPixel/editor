// Import Third-party Dependencies
import { definePreferences } from "@jolly-pixel/preferences";

export function toggleScope(
  name: string,
  label: string
) {
  return definePreferences({
    name,
    label,
    fields: {
      enabled: {
        type: "boolean",
        label: "Enabled",
        default: false
      }
    }
  });
}

export function chordScope(
  name: string,
  label: string
) {
  return definePreferences({
    name,
    label,
    fields: {
      toggle: {
        type: "chord",
        label: "Toggle",
        default: ["g"]
      }
    }
  });
}
