// Import Node.js Dependencies
import assert from "node:assert/strict";
import { it } from "node:test";

// Import Third-party Dependencies
import type { Page } from "@playwright/test";

// Import Internal Dependencies
import {
  FORCE_WEBGL,
  openProbePage
} from "../../helpers/gpu/probePage.ts";
import type {
  BlockLightProbe,
  BlockLightProbeOptions
} from "./fixtures/blockLight.ts";

// CONSTANTS
const kTolerance = 3;
const kProbedCells = [1, 4, 7, 8, 11];
const kShadowContrast = 20;

async function render(
  page: Page,
  options: Omit<BlockLightProbeOptions, "forceWebGL">
): Promise<BlockLightProbe> {
  return page.evaluate(async(probeOptions) => {
    const modulePath = "/probe.js";
    const { renderBlockLightScene }: typeof import("./fixtures/blockLight.ts") =
      await import(modulePath);

    return renderBlockLightScene(probeOptions);
  }, {
    ...options,
    forceWebGL: FORCE_WEBGL
  });
}

function assertFadesWithDistance(
  probe: BlockLightProbe
): void {
  const levels = kProbedCells.map((cell) => probe.floor[cell]);
  assert.ok(
    levels.every((level, index) => index === 0 || level < levels[index - 1]),
    `floor must darken away from the light, across the chunk border: ${JSON.stringify(levels)}`
  );
  assert.ok(levels[0] > 150, `the cell next to the light is bright: ${levels[0]}`);
}

it("glows with the block texture and lights the floor around it on the GPU", {
  timeout: 120_000
}, async() => {
  const { page, errors, close } = await openProbePage(
    new URL("./fixtures/blockLight.ts", import.meta.url)
  );
  try {
    const lambert = await render(page, {
      material: "lambert",
      strength: 1
    });
    assertFadesWithDistance(lambert);

    const standard = await render(page, {
      material: "standard",
      strength: 1
    });
    assertFadesWithDistance(standard);

    const metallic = await render(page, {
      material: "standard",
      strength: 1,
      floorMetalness: 0.85
    });
    assertFadesWithDistance(metallic);

    const glow = await render(page, {
      material: "lambert",
      strength: 1,
      output: "emissive"
    });
    assert.ok(
      glow.emitter[0] > 255 - kTolerance,
      `the emitter writes its glow to the emissive output: ${glow.emitter}`
    );
    assert.ok(
      kProbedCells.every((cell) => glow.floor[cell] < kTolerance),
      `received block light stays out of the emissive output: ${JSON.stringify(glow.floor)}`
    );

    const focused = await render(page, {
      material: "lambert",
      strength: 1,
      falloff: "focused"
    });
    assertFadesWithDistance(focused);
    assert.ok(
      focused.floor[1] > lambert.floor[1] && focused.floor[8] < lambert.floor[8],
      `focused is brighter near the light, darker far away: ${focused.floor}`
    );

    const shaded = await render(page, {
      material: "lambert",
      strength: 1,
      shadowFill: 0
    });
    const filled = await render(page, {
      material: "lambert",
      strength: 1,
      shadowFill: 2
    });
    const sunlit = shaded.floor[6] - lambert.floor[6];
    const shadowed = shaded.floor[2] - lambert.floor[2];
    assert.ok(
      sunlit > kShadowContrast && shadowed < kTolerance,
      `the sun lights cell 6 and the block shades cell 2: ${sunlit}, ${shadowed}`
    );
    assert.ok(
      filled.floor[2] - shaded.floor[2] > kShadowContrast,
      `block light washes out the shadow next to the light: ${filled.floor[2]} vs ${shaded.floor[2]}`
    );

    const off = await render(page, {
      material: "lambert",
      strength: 0
    });
    assert.ok(
      kProbedCells.every((cell) => off.floor[cell] < kTolerance),
      `no block light leaves the unlit floor black: ${JSON.stringify(off.floor)}`
    );
    const [red, green, blue] = off.emitter;
    assert.ok(
      red > 255 - kTolerance && green < kTolerance && blue < kTolerance,
      `a white emissive glows in the red texture colour: ${off.emitter}`
    );
    assert.deepEqual(errors, []);
  }
  finally {
    await close();
  }
});
