// Import Third-party Dependencies
import { definePreferences } from "@jolly-pixel/preferences";

export const SHADER_PREVIEW_PREFERENCES = definePreferences({
  name: "shader-preview",
  label: "Shader preview",
  fields: {
    assets: {
      type: "entries",
      label: "Preview per shader",
      group: "Shader preview",
      description: "Clearing it shows every shader on a sphere at ×1 again",
      default: {}
    }
  }
});

export default [SHADER_PREVIEW_PREFERENCES];
