// Import Third-party Dependencies
import {
  svg,
  type SVGTemplateResult
} from "lit";
import {
  unsafeSVG
} from "lit/directives/unsafe-svg.js";

export type BuiltinIconName =
  | "chevron"
  | "close"
  | "plus"
  | "revert"
  | "drag"
  | "lock"
  | "eye"
  | "search"
  | "folder"
  | "check"
  | "info"
  | "warning"
  | "error"
  | "trash"
  | "settings"
  | "eyedropper"
  | "undo"
  | "redo"
  | "duplicate"
  | "pencil"
  | "play"
  | "pause"
  | "stop"
  | "record"
  | "loop"
  | "import"
  | "export"
  | "more"
  | "pop-out"
  | "pop-in";
export type IconName = BuiltinIconName | (string & {});
export type IconGlyph = string | SVGTemplateResult;

// CONSTANTS
export const ICON_TONES = [
  "coral",
  "amber",
  "lime",
  "teal",
  "sky",
  "violet",
  "pink"
] as const;
export const DEFAULT_ICON_VIEW_BOX = "0 0 24 24";
const kIcons = new Map<string, RegisteredIcon>();

export type IconTone = typeof ICON_TONES[number];

export interface RegisterIconOptions {
  tone?: IconTone;
  /**
   * @default DEFAULT_ICON_VIEW_BOX
   */
  viewBox?: string;
}

interface RegisteredIcon extends RegisterIconOptions {
  glyph: SVGTemplateResult;
}

export function registerIcon(
  name: string,
  glyph: IconGlyph,
  options: RegisterIconOptions = {}
): void {
  kIcons.set(name, {
    ...options,
    glyph: typeof glyph === "string"
      ? svg`${unsafeSVG(glyph)}`
      : glyph
  });
}

export function iconViewBox(
  name: IconName
): string {
  return kIcons.get(name)?.viewBox ?? DEFAULT_ICON_VIEW_BOX;
}

export function iconTone(
  name: IconName
): IconTone | null {
  return kIcons.get(name)?.tone ?? null;
}

export function isIconTone(
  value: string
): value is IconTone {
  return ICON_TONES.some((tone) => tone === value);
}

export function getIcon(
  name: IconName
): SVGTemplateResult | null {
  return kIcons.get(name)?.glyph ?? null;
}

export function hasIcon(
  name: IconName
): boolean {
  return kIcons.has(name);
}
