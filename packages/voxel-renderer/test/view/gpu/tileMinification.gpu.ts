// Import Node.js Dependencies
import assert from "node:assert/strict";
import { it } from "node:test";

// Import Internal Dependencies
import {
  FORCE_WEBGL,
  openProbePage
} from "../../helpers/gpu/probePage.ts";
import type {
  MinificationProbe,
  MinificationProbeOptions,
  MinificationVariant
} from "./fixtures/tileMinification.ts";

// CONSTANTS
const kTolerance = 8;
const kVariants: MinificationVariant[] = ["near", "far", "blended"];

it("averages a distant partial face over its own part of the tile", {
  timeout: 120_000
}, async() => {
  const { page, errors, close } = await openProbePage(
    new URL("./fixtures/tileMinification.ts", import.meta.url)
  );
  try {
    for (const variant of kVariants) {
      const probe = await page.evaluate(async(options) => {
        const modulePath = "/probe.js";
        const { renderDistantPoles }: typeof import("./fixtures/tileMinification.ts") =
          await import(modulePath);

        return renderDistantPoles(options);
      }, {
        forceWebGL: FORCE_WEBGL,
        variant
      } satisfies MinificationProbeOptions) satisfies MinificationProbe;
      const report = `${variant}: ${JSON.stringify(probe)}`;

      assert.ok(probe.maxRed > 64, `the poles must be drawn, ${report}`);
      assert.ok(
        probe.maxGreen <= kTolerance && probe.maxBlue <= kTolerance,
        `a pole top reads the white rim of its tile, ${report}`
      );
    }
    assert.deepEqual(errors, []);
  }
  finally {
    await close();
  }
});
