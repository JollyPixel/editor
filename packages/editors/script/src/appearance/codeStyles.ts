// Import Third-party Dependencies
import { unsafeCSS } from "lit";

// Import Internal Dependencies
import {
  CODE_TEXT_COLORS,
  DEFAULT_CODE_THEME
} from "./codeThemes.ts";

// CONSTANTS
export const SYSTEM_CODE_FONT = "ui-monospace, \"Cascadia Code\", \"SF Mono\", Consolas, monospace";
const { light: kLight, dark: kDark } = DEFAULT_CODE_THEME;
export const CODE_APPEARANCE = unsafeCSS(`
  :host {
    --code-font-family: var(--code-theme-font-family, ${SYSTEM_CODE_FONT});
    --code-font-size: var(--code-theme-font-size, 13px);
    --code-background: var(--code-theme-background, var(--jolly-surface-sunken));
    --code-block-background: var(--code-theme-background, var(--jolly-control-bg-muted));
    ${CODE_TEXT_COLORS.map((color) => (
      `--code-${color}: var(--code-theme-${color}, light-dark(${kLight[color]}, ${kDark[color]}));`
    )).join("\n    ")}
  }
`);
