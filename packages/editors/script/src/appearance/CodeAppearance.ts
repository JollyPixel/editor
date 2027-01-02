// Import Internal Dependencies
import type { CodePreferences } from "../preferences.ts";
import { SYSTEM_CODE_FONT } from "./codeStyles.ts";
import {
  CODE_TEXT_COLORS,
  CODE_THEMES,
  type CodeTheme
} from "./codeThemes.ts";

// CONSTANTS
const kFontFamilies: Record<CodePreferences["font"], string> = {
  system: SYSTEM_CODE_FONT,
  "roboto-mono": `"Roboto Mono", ${SYSTEM_CODE_FONT}`,
  "cascadia-code": `"Cascadia Code", ${SYSTEM_CODE_FONT}`,
  "fira-code": `"Fira Code", ${SYSTEM_CODE_FONT}`,
  "jetbrains-mono": `"JetBrains Mono", ${SYSTEM_CODE_FONT}`,
  "source-code-pro": `"Source Code Pro", ${SYSTEM_CODE_FONT}`
};
const kLineRatios: Record<CodePreferences["lineHeight"], number> = {
  compact: 1.35,
  normal: 1.54,
  relaxed: 1.8
};

export class CodeAppearance {
  readonly lineHeight: number;

  #fontFamily: string;
  #fontSize: number;
  #theme: CodeTheme | null;

  constructor(
    preferences: Pick<CodePreferences, "theme" | "font" | "fontSize" | "lineHeight">
  ) {
    const { theme, font, fontSize, lineHeight } = preferences;

    this.lineHeight = Math.round(fontSize * kLineRatios[lineHeight]);
    this.#fontFamily = kFontFamilies[font];
    this.#fontSize = fontSize;
    this.#theme = theme === "default" ? null : CODE_THEMES[theme];
  }

  applyTo(
    style: Pick<CSSStyleDeclaration, "setProperty" | "removeProperty">
  ): void {
    style.setProperty("--code-theme-font-family", this.#fontFamily);
    style.setProperty("--code-theme-font-size", `${this.#fontSize}px`);
    for (const color of ["background", ...CODE_TEXT_COLORS] as const) {
      if (this.#theme === null) {
        style.removeProperty(`--code-theme-${color}`);
      }
      else {
        const { light, dark } = this.#theme;
        style.setProperty(`--code-theme-${color}`, `light-dark(${light[color]}, ${dark[color]})`);
      }
    }
  }
}
