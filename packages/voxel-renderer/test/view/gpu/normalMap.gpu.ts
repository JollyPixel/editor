// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { withProbe } from "../../helpers/gpu/probePage.ts";
import type {
  NormalProbe,
  NormalProbeOptions,
  NormalTile
} from "./fixtures/normalMap.ts";

// CONSTANTS
const kTolerance = 3;
const kMargin = 10;

function assertUniform(
  probe: NormalProbe,
  message: string
): void {
  const values = Object.values(probe);
  assert.ok(
    Math.max(...values) - Math.min(...values) <= kTolerance,
    `${message}: ${JSON.stringify(probe)}`
  );
}

function assertBrighter(
  probe: NormalProbe,
  order: [NormalTile, NormalTile, NormalTile]
): void {
  const [bright, middle, dark] = order.map((tile) => probe[tile]);
  assert.ok(
    bright > middle + kMargin && middle > dark + kMargin,
    `expected ${order.join(" > ")}: ${JSON.stringify(probe)}`
  );
}

it("perturbs voxel lighting with a tangent-space normal atlas on the GPU", {
  timeout: 120_000
}, () => withProbe<NormalProbeOptions, NormalProbe>(
  new URL("./fixtures/normalMap.ts", import.meta.url),
  async(render) => {
    const plain = await render({ light: [1, 0, 1], normal: false });
    assertUniform(plain, "faces without a normal atlas share one shade");
    const scaledOut = await render({ light: [1, 0, 1], normalScale: 0 });
    assertUniform(scaledOut, "a zero normal scale keeps the geometric normal");

    const fromRight = await render({ light: [1, 0, 1] });
    assert.ok(Math.abs(fromRight.flat - plain.flat) <= kTolerance);
    assertBrighter(fromRight, ["right", "flat", "left"]);
    assertBrighter(
      await render({ light: [1, 0, 1], material: "standard" }),
      ["right", "flat", "left"]
    );

    const fromAbove = await render({ light: [0, 1, 1] });
    assertBrighter(fromAbove, ["up", "flat", "down"]);
    assert.ok(
      Math.abs(fromRight.right - fromAbove.up) <= kTolerance &&
      Math.abs(fromRight.left - fromAbove.down) <= kTolerance,
      `tilts along u and v weigh the same in a wide atlas: ${JSON.stringify({ fromRight, fromAbove })}`
    );
  }
));
