// Import Third-party Dependencies
import {
  defineKeyBindings,
  definePreferences,
  type PreferenceValues
} from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { CODE_KEY_BINDINGS } from "./keybindings/codeActions.ts";

export const CODE_PREFERENCES = definePreferences({
  name: "code",
  label: "Code",
  fields: {
    theme: {
      type: "enum",
      label: "Color theme",
      group: "Text",
      description: "Each theme has a light and a dark version, and follows the theme of the studio",
      options: [
        {
          value: "default",
          label: "Default"
        },
        {
          value: "high-contrast",
          label: "High contrast"
        },
        {
          value: "catppuccin",
          label: "Catppuccin"
        },
        {
          value: "gruvbox",
          label: "Gruvbox"
        },
        {
          value: "one",
          label: "One"
        },
        {
          value: "solarized",
          label: "Solarized"
        }
      ],
      default: "default"
    },
    font: {
      type: "enum",
      label: "Font",
      group: "Text",
      description: "Fonts other than System and Roboto Mono must be installed on your computer",
      options: [
        {
          value: "system",
          label: "System"
        },
        {
          value: "roboto-mono",
          label: "Roboto Mono"
        },
        {
          value: "cascadia-code",
          label: "Cascadia Code"
        },
        {
          value: "fira-code",
          label: "Fira Code"
        },
        {
          value: "jetbrains-mono",
          label: "JetBrains Mono"
        },
        {
          value: "source-code-pro",
          label: "Source Code Pro"
        }
      ],
      default: "system"
    },
    fontSize: {
      type: "range",
      label: "Font size",
      group: "Text",
      min: 10,
      max: 24,
      default: 13
    },
    lineHeight: {
      type: "enum",
      label: "Line height",
      group: "Text",
      options: [
        {
          value: "compact",
          label: "Compact"
        },
        {
          value: "normal",
          label: "Normal"
        },
        {
          value: "relaxed",
          label: "Relaxed"
        }
      ],
      default: "normal"
    },
    lineNumbers: {
      type: "boolean",
      label: "Line numbers",
      group: "Display",
      default: true
    },
    activeLine: {
      type: "boolean",
      label: "Highlight the current line",
      group: "Display",
      default: true
    },
    indentGuides: {
      type: "boolean",
      label: "Indent guides",
      group: "Display",
      default: false
    },
    whitespace: {
      type: "boolean",
      label: "Visible spaces and tabs",
      group: "Display",
      default: false
    },
    ruler: {
      type: "enum",
      label: "Ruler",
      group: "Display",
      description: "A vertical line at a column, to keep lines short",
      options: [
        {
          value: "off",
          label: "Off"
        },
        {
          value: "80",
          label: "80 columns"
        },
        {
          value: "100",
          label: "100 columns"
        },
        {
          value: "120",
          label: "120 columns"
        }
      ],
      default: "off"
    },
    closePairs: {
      type: "boolean",
      label: "Close brackets and quotes",
      group: "Typing",
      default: true
    },
    completions: {
      type: "enum",
      label: "Completions",
      group: "Typing",
      options: [
        {
          value: "typing",
          label: "While typing"
        },
        {
          value: "manual",
          label: "On Ctrl+Space"
        }
      ],
      default: "typing"
    },
    acceptOnEnter: {
      type: "boolean",
      label: "Enter accepts a completion",
      group: "Typing",
      description: "Off, Enter starts a new line and only Tab accepts",
      default: true
    },
    problems: {
      type: "enum",
      label: "Problems",
      group: "Problems and hints",
      description: "The type and lint problems to underline",
      options: [
        {
          value: "all",
          label: "Errors and warnings"
        },
        {
          value: "errors",
          label: "Errors only"
        },
        {
          value: "none",
          label: "None"
        }
      ],
      default: "all"
    },
    problemMessages: {
      type: "boolean",
      label: "Messages at the end of lines",
      group: "Problems and hints",
      default: false
    },
    hover: {
      type: "enum",
      label: "Hints on hover",
      group: "Problems and hints",
      description: "The type, documentation and problems of the code under the pointer",
      options: [
        {
          value: "off",
          label: "Off"
        },
        {
          value: "quick",
          label: "After 0.15 s"
        },
        {
          value: "normal",
          label: "After 0.4 s"
        },
        {
          value: "slow",
          label: "After 1 s"
        }
      ],
      default: "normal"
    }
  }
});

export type CodePreferences = PreferenceValues<typeof CODE_PREFERENCES.fields>;

export const CODE_KEYBINDINGS = defineKeyBindings({
  name: "code-keybindings",
  label: "Code",
  defaults: CODE_KEY_BINDINGS,
  actions: {
    "line.comment": {
      label: "Toggle comment",
      group: "Lines"
    },
    "line.moveUp": {
      label: "Move up",
      group: "Lines"
    },
    "line.moveDown": {
      label: "Move down",
      group: "Lines"
    },
    "line.duplicate": {
      label: "Duplicate",
      group: "Lines"
    },
    "line.delete": {
      label: "Delete",
      group: "Lines"
    },
    "search.find": {
      label: "Find",
      group: "Search"
    },
    "search.replace": {
      label: "Replace",
      group: "Search"
    },
    "search.next": {
      label: "Next match",
      group: "Search"
    },
    "search.previous": {
      label: "Previous match",
      group: "Search"
    },
    "search.line": {
      label: "Go to line",
      group: "Search"
    }
  }
});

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

export default [
  CODE_PREFERENCES,
  CODE_KEYBINDINGS,
  SHADER_PREVIEW_PREFERENCES,
  MARKDOWN_PREFERENCES
];
