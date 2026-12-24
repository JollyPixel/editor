// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { withProbe } from "../../helpers/gpu/probePage.ts";
import type { MinificationProbeOptions } from "./fixtures/tileMinification.ts";

// CONSTANTS
const kTolerance = 8;

it("averages a distant partial face over its own part of the tile", {
  timeout: 300_000
}, () => withProbe<MinificationProbeOptions, number[]>(
  new URL("./fixtures/tileMinification.ts", import.meta.url),
  async(render) => {
    for (const variant of ["near", "far", "blended"] as const) {
      const brightest = await render({ variant });
      const [red, green, blue] = brightest;
      assert.ok(red > 64, `the poles must be drawn, ${variant}: ${brightest}`);
      assert.ok(
        green <= kTolerance && blue <= kTolerance,
        `a pole top reads the white rim of its tile, ${variant}: ${brightest}`
      );
    }
  }
));
