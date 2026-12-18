// Import Third-party Dependencies
import type {
  Mode,
  PixelArtCanvas
} from "@jolly-pixel/pixel-draw.renderer";

// CONSTANTS
const kToolOptionModes = {
  pickColor: "paint",
  fillGlobal: "fill",
  fillUvClip: "fill",
  selectShape: "select"
} as const satisfies Record<string, Mode>;

const kVariantOptions: Partial<Record<Mode, ToolOptionName>> = {
  paint: "pickColor",
  fill: "fillGlobal",
  select: "selectShape"
};

export type ToolOptionName = keyof typeof kToolOptionModes;

const kToolOptionNames = Object.keys(kToolOptionModes) as ToolOptionName[];

export type ToolOptions = Record<ToolOptionName, boolean>;

export interface ToolOption {
  name: ToolOptionName;
  value: boolean;
}

export const DEFAULT_TOOL_OPTIONS: Readonly<ToolOptions> = {
  pickColor: false,
  fillGlobal: false,
  fillUvClip: false,
  selectShape: false
};

export function readToolOptions(
  canvas: PixelArtCanvas
): ToolOptions {
  const { brush, fill, select } = canvas.tools;

  return {
    pickColor: brush.pickArmed,
    fillGlobal: fill.global,
    fillUvClip: fill.uvClip,
    selectShape: select.shape
  };
}

export function toolOptionsChanged(
  next: Readonly<ToolOptions>,
  previous: Readonly<ToolOptions> | undefined
): boolean {
  return previous === undefined ||
    kToolOptionNames.some((name) => next[name] !== previous[name]);
}

export function writeToolOptions(
  canvas: PixelArtCanvas,
  options: Readonly<ToolOptions>
): void {
  const { brush, fill, select } = canvas.tools;

  brush.pickArmed = canvas.mode === "paint" && options.pickColor;
  fill.global = options.fillGlobal;
  fill.uvClip = options.fillUvClip;
  select.shape = options.selectShape;
}

export function switchTool(
  canvas: PixelArtCanvas,
  mode: Mode
): void {
  if (canvas.mode !== mode) {
    canvas.mode = mode;

    return;
  }

  const name = kVariantOptions[mode];
  if (name !== undefined) {
    applyToolOption(canvas, {
      name,
      value: name !== "pickColor" && !readToolOptions(canvas)[name]
    });
  }
}

export function applyToolOption(
  canvas: PixelArtCanvas,
  option: ToolOption
): void {
  canvas.mode = kToolOptionModes[option.name];
  writeToolOptions(canvas, {
    ...readToolOptions(canvas),
    [option.name]: option.value
  });
}
