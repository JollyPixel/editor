// Import Internal Dependencies
import { oklabToGamutRgb } from "./gamut.ts";
import {
  hueDirection,
  oklabPolar,
  rgbToOklab
} from "./oklab.ts";
import { clampUnit } from "../../math.ts";
import type {
  OKLCHA,
  RGBA
} from "../../types.ts";

export function rgbToOklch(
  color: RGBA
): OKLCHA {
  const lab = rgbToOklab(color);
  const { c, h } = oklabPolar(lab);

  return {
    l: lab.l,
    c,
    h,
    a: clampUnit(color.a)
  };
}

export function oklchToRgb(
  color: OKLCHA
): RGBA {
  const chroma = Math.max(color.c, 0);
  const { a, b } = hueDirection(color.h);

  return oklabToGamutRgb(
    {
      l: clampUnit(color.l),
      a: chroma * a,
      b: chroma * b
    },
    color.a
  );
}
