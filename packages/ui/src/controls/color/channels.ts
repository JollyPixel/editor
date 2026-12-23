// Import Third-party Dependencies
import type {
  HSVA,
  HueSpace,
  RGBA
} from "@jolly-pixel/color";
import { clamp } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { NumericRange } from "../../core/numeric/NumericRange.ts";
import { ChannelModel } from "./ChannelModel.ts";

// CONSTANTS
export const CHANNEL_RANGES: Readonly<Record<ColorChannel, NumericRange>> = {
  r: new NumericRange({
    step: 1,
    min: 0,
    max: 255
  }),
  g: new NumericRange({
    step: 1,
    min: 0,
    max: 255
  }),
  b: new NumericRange({
    step: 1,
    min: 0,
    max: 255
  }),
  h: new NumericRange({
    step: 1,
    min: 0,
    max: 360
  }),
  s: new NumericRange({
    step: 1,
    min: 0,
    max: 100
  }),
  l: new NumericRange({
    step: 1,
    min: 0,
    max: 100
  }),
  okl: new NumericRange({
    step: 1,
    min: 0,
    max: 100
  }),
  okc: new NumericRange({
    step: 0.001,
    min: 0,
    max: 0.4
  }),
  okh: new NumericRange({
    step: 1,
    min: 0,
    max: 360
  }),
  a: new NumericRange({
    step: 1,
    min: 0,
    max: 100
  })
};
export const CHANNEL_ROWS: Readonly<
  Record<ColorPickerChannels, ReadonlyArray<[ColorChannel, ColorChannel]>>
> = {
  hsl: [
    ["r", "h"],
    ["g", "s"],
    ["b", "l"]
  ],
  oklch: [
    ["r", "okl"],
    ["g", "okc"],
    ["b", "okh"]
  ]
};
const kByte = 255;
const kPercent = 100;

export type ColorPickerChannels = "hsl" | "oklch";

export type ColorChannel =
  | "r"
  | "g"
  | "b"
  | "h"
  | "s"
  | "l"
  | "okl"
  | "okc"
  | "okh"
  | "a";

export type ChannelValues = Record<ColorChannel, number>;

export function channelValues(
  point: HSVA,
  space: HueSpace
): ChannelValues {
  const rgb = space.toRgb(point);

  return {
    r: Math.round(rgb.r * kByte),
    g: Math.round(rgb.g * kByte),
    b: Math.round(rgb.b * kByte),
    ...ChannelModel.hsl.read(point, space),
    ...ChannelModel.oklch.read(point, space),
    a: Math.round(point.a * kPercent)
  };
}

export function applyChannel(
  point: HSVA,
  channel: ColorChannel,
  value: number,
  space: HueSpace
): HSVA {
  const { min, max } = CHANNEL_RANGES[channel];
  const bounded = clamp(value, min, max);
  if (bounded === channelValues(point, space)[channel]) {
    return point;
  }

  switch (channel) {
    case "r":
    case "g":
    case "b": {
      const rgb = space.toRgb(point);
      const next: RGBA = {
        r: Math.round(rgb.r * kByte) / kByte,
        g: Math.round(rgb.g * kByte) / kByte,
        b: Math.round(rgb.b * kByte) / kByte,
        a: point.a,
        [channel]: bounded / kByte
      };

      return space.fromRgb(next, point);
    }
    case "h":
    case "s":
    case "l":
      return ChannelModel.hsl.write(point, channel, bounded, space);
    case "okl":
    case "okc":
    case "okh":
      return ChannelModel.oklch.write(point, channel, bounded, space);
    default:
      return {
        ...point,
        a: bounded / kPercent
      };
  }
}
