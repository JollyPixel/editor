// Import Third-party Dependencies
import { HOST_PREFERENCES } from "@jolly-pixel/editor.host/preferences";
import { definePreferences } from "@jolly-pixel/preferences";
import type { ShellPreferences } from "@jolly-pixel/server";

export const STUDIO_PREFERENCES = definePreferences({
  name: "studio",
  label: "Appearance",
  fields: {
    theme: {
      type: "enum",
      label: "Theme",
      group: "Theme",
      options: [
        {
          value: "auto",
          label: "System"
        },
        {
          value: "light",
          label: "Light"
        },
        {
          value: "dark",
          label: "Dark"
        }
      ],
      default: "auto"
    },
    density: {
      type: "enum",
      label: "Density",
      group: "Theme",
      options: [
        {
          value: "compact",
          label: "Compact"
        },
        {
          value: "default",
          label: "Default"
        },
        {
          value: "comfortable",
          label: "Comfortable"
        }
      ],
      default: "default"
    },
    fieldHelp: {
      type: "boolean",
      label: "Show help in Settings",
      group: "Theme",
      description: "Captions under each setting; off folds them into an information icon",
      default: true
    }
  }
});

export const STUDIO_GENERAL_PREFERENCES = definePreferences({
  name: "studio-general",
  label: "Studio",
  fields: {
    prefetchEditors: {
      type: "boolean",
      label: "Prefetch editors",
      group: "Loading",
      description: "Downloads every editor while the studio is idle, so the first tab of each opens faster",
      default: true
    },
    clearDebugOnPlay: {
      type: "boolean",
      label: "Clear the debug log",
      group: "Play",
      description: "Empties the Debug tab each time a game starts, instead of keeping earlier runs",
      default: false
    },
    playStats: {
      type: "boolean",
      label: "Performance HUD",
      group: "Play",
      description: "Frame rate and draw calls in a corner of the game window",
      default: false
    }
  }
});

export const SHELL_PREFERENCES: ShellPreferences = {
  scopes: [STUDIO_PREFERENCES, STUDIO_GENERAL_PREFERENCES],
  common: HOST_PREFERENCES
};
