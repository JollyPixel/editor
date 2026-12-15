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

export const MARKDOWN_PREFERENCES = definePreferences({
  name: "markdown",
  label: "Markdown",
  fields: {
    mode: {
      type: "enum",
      label: "Markdown files open in",
      group: "Markdown",
      description: "Visual edits the rendered page; Source shows the Markdown beside a preview",
      options: [
        {
          value: "visual",
          label: "Visual"
        },
        {
          value: "source",
          label: "Source"
        }
      ],
      default: "visual"
    }
  }
});

export default [SHADER_PREVIEW_PREFERENCES, MARKDOWN_PREFERENCES];
