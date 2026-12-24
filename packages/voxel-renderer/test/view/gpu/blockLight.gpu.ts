// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { withProbe } from "../../helpers/gpu/probePage.ts";
import type {
  BlockLightProbe,
  BlockLightProbeOptions
} from "./fixtures/blockLight.ts";

// CONSTANTS
const kTolerance = 3;
const kProbedCells = [1, 4, 7, 8, 11];
const kShadowContrast = 15;

it("glows with the block texture and lights the floor around it on the GPU", {
  timeout: 120_000
}, () => withProbe<BlockLightProbeOptions, BlockLightProbe>(
  new URL("./fixtures/blockLight.ts", import.meta.url),
  async(render) => {
    const variants: Parameters<typeof render>[0][] = [
      {},
      { falloff: "focused" },
      { material: "standard" },
      { material: "standard", floorMetalness: 0.85 }
    ];
    const lit: BlockLightProbe[] = [];
    for (const variant of variants) {
      const probe = await render(variant);
      const levels = kProbedCells.map((cell) => probe.floor[cell]);
      const message = `${JSON.stringify(variant)}: ${levels}`;
      assert.ok(
        levels.every((level, index) => index === 0 || level < levels[index - 1]),
        `floor must darken away from the light, across the chunk border, ${message}`
      );
      assert.ok(levels[0] > 150, `the cell next to the light is bright, ${message}`);
      lit.push(probe);
    }
    const [wide, focused] = lit;
    assert.ok(
      focused.floor[1] > wide.floor[1] && focused.floor[8] < wide.floor[8],
      `focused is brighter near the light, darker far away: ${focused.floor}`
    );

    const glow = await render({ output: "emissive" });
    assert.ok(
      glow.emitter[0] > 255 - kTolerance,
      `the emitter writes its glow to the emissive output: ${glow.emitter}`
    );
    assert.ok(
      kProbedCells.every((cell) => glow.floor[cell] < kTolerance),
      `received block light stays out of the emissive output: ${glow.floor}`
    );

    const shaded = await render({ shadowFill: 0 });
    const filled = await render({ shadowFill: 2 });
    const sunlit = shaded.floor[6] - wide.floor[6];
    const shadowed = shaded.floor[2] - wide.floor[2];
    assert.ok(
      sunlit > kShadowContrast && shadowed < kTolerance,
      `the sun lights cell 6 and the block shades cell 2: ${sunlit}, ${shadowed}`
    );
    assert.ok(
      filled.floor[2] - shaded.floor[2] > kShadowContrast,
      `block light washes out the shadow next to the light: ${filled.floor[2]} vs ${shaded.floor[2]}`
    );

    const off = await render({ strength: 0 });
    assert.ok(
      kProbedCells.every((cell) => off.floor[cell] < kTolerance),
      `no block light leaves the unlit floor black: ${off.floor}`
    );
    const [red, green, blue] = off.emitter;
    assert.ok(
      red > 255 - kTolerance && green < kTolerance && blue < kTolerance,
      `a white emissive glows in the red texture colour: ${off.emitter}`
    );
  }
));
