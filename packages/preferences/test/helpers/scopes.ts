// Import Internal Dependencies
import { definePreferences } from "#src/index.ts";

export const VIEW = definePreferences({
  name: "view",
  label: "View",
  fields: {
    grid: {
      type: "boolean",
      label: "Grid",
      default: true
    },
    lighting: {
      type: "enum",
      label: "Lighting",
      group: "Scene",
      options: [
        {
          value: "day",
          label: "Day"
        },
        {
          value: "night",
          label: "Night"
        }
      ],
      default: "day"
    },
    undo: {
      type: "chord",
      label: "Undo",
      default: ["Mod+z"]
    },
    speed: {
      type: "range",
      label: "Speed",
      min: 0.25,
      max: 4,
      default: 1
    },
    background: {
      type: "color",
      label: "Background",
      group: "Scene",
      default: null
    },
    copy: {
      type: "chord",
      label: "Copy",
      group: "Clipboard",
      default: ["Mod+c"]
    },
    forward: {
      type: "key",
      label: "Forward",
      default: ["KeyW"]
    },
    tabs: {
      type: "entries",
      label: "Tabs",
      default: {}
    }
  }
});
