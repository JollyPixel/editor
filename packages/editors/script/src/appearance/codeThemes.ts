// Import Internal Dependencies
import type { CodePreferences } from "../preferences.ts";

// CONSTANTS
export const CODE_TEXT_COLORS = [
  "foreground",
  "keyword",
  "string",
  "comment",
  "class",
  "property",
  "entity",
  "jsxliterals"
] as const;

export type CodeTextColor = typeof CODE_TEXT_COLORS[number];

export type CodeColor = CodeTextColor | "background";

export interface CodeTheme<TColor extends string = CodeColor> {
  readonly light: Readonly<Record<TColor, string>>;
  readonly dark: Readonly<Record<TColor, string>>;
}

export const DEFAULT_CODE_THEME: CodeTheme<CodeTextColor> = {
  light: {
    foreground: "#24292f",
    keyword: "#cf222e",
    string: "#0a3069",
    comment: "#6e7781",
    class: "#0550ae",
    property: "#953800",
    entity: "#8250df",
    jsxliterals: "#116329"
  },
  dark: {
    foreground: "#d4d8de",
    keyword: "#f97583",
    string: "#9ecbff",
    comment: "#7d8590",
    class: "#79b8ff",
    property: "#ffab70",
    entity: "#b392f0",
    jsxliterals: "#85e89d"
  }
};
export const CODE_THEMES = {
  "high-contrast": {
    light: {
      background: "#ffffff",
      foreground: "#0e1116",
      keyword: "#a0111f",
      string: "#032563",
      comment: "#4b535d",
      class: "#023b95",
      property: "#702c00",
      entity: "#622cbc",
      jsxliterals: "#024c1a"
    },
    dark: {
      background: "#0a0c10",
      foreground: "#f0f3f6",
      keyword: "#ff9492",
      string: "#addcff",
      comment: "#bdc4cc",
      class: "#91cbff",
      property: "#ffb757",
      entity: "#dbb7ff",
      jsxliterals: "#72f088"
    }
  },
  catppuccin: {
    light: {
      background: "#eff1f5",
      foreground: "#4c4f69",
      keyword: "#8839ef",
      string: "#40a02b",
      comment: "#7c7f93",
      class: "#df8e1d",
      property: "#7287fd",
      entity: "#1e66f5",
      jsxliterals: "#179299"
    },
    dark: {
      background: "#1e1e2e",
      foreground: "#cdd6f4",
      keyword: "#cba6f7",
      string: "#a6e3a1",
      comment: "#9399b2",
      class: "#f9e2af",
      property: "#b4befe",
      entity: "#89b4fa",
      jsxliterals: "#94e2d5"
    }
  },
  gruvbox: {
    light: {
      background: "#fbf1c7",
      foreground: "#3c3836",
      keyword: "#9d0006",
      string: "#79740e",
      comment: "#928374",
      class: "#b57614",
      property: "#076678",
      entity: "#427b58",
      jsxliterals: "#af3a03"
    },
    dark: {
      background: "#282828",
      foreground: "#ebdbb2",
      keyword: "#fb4934",
      string: "#b8bb26",
      comment: "#928374",
      class: "#fabd2f",
      property: "#83a598",
      entity: "#8ec07c",
      jsxliterals: "#fe8019"
    }
  },
  one: {
    light: {
      background: "#fafafa",
      foreground: "#383a42",
      keyword: "#a626a4",
      string: "#50a14f",
      comment: "#a0a1a7",
      class: "#c18401",
      property: "#e45649",
      entity: "#4078f2",
      jsxliterals: "#0184bc"
    },
    dark: {
      background: "#282c34",
      foreground: "#abb2bf",
      keyword: "#c678dd",
      string: "#98c379",
      comment: "#7f848e",
      class: "#e5c07b",
      property: "#e06c75",
      entity: "#61afef",
      jsxliterals: "#56b6c2"
    }
  },
  solarized: {
    light: {
      background: "#fdf6e3",
      foreground: "#657b83",
      keyword: "#859900",
      string: "#2aa198",
      comment: "#93a1a1",
      class: "#b58900",
      property: "#cb4b16",
      entity: "#268bd2",
      jsxliterals: "#6c71c4"
    },
    dark: {
      background: "#002b36",
      foreground: "#839496",
      keyword: "#859900",
      string: "#2aa198",
      comment: "#586e75",
      class: "#b58900",
      property: "#cb4b16",
      entity: "#268bd2",
      jsxliterals: "#6c71c4"
    }
  }
} satisfies Record<Exclude<CodePreferences["theme"], "default">, CodeTheme>;
