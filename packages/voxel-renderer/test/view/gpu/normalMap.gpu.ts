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
  NormalProbe,
  NormalProbeOptions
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
  order: [keyof NormalProbe, keyof NormalProbe, keyof NormalProbe]
): void {
  const [bright, middle, dark] = order;
  assert.ok(
    probe[bright] > probe[middle] + kMargin && probe[middle] > probe[dark] + kMargin,
    `expected ${order.join(" > ")}: ${JSON.stringify(probe)}`
  );
}

async function render(
  page: Page,
  options: Omit<NormalProbeOptions, "forceWebGL">
): Promise<NormalProbe> {
  return page.evaluate(async(probeOptions) => {
    const modulePath = "/probe.js";
    const { renderNormalScene }: typeof import("./fixtures/normalMap.ts") =
      await import(modulePath);

    return renderNormalScene(probeOptions);
  }, {
    ...options,
    forceWebGL: FORCE_WEBGL
  });
}

it("perturbs voxel lighting with a tangent-space normal atlas on the GPU", {
  timeout: 120_000
}, async() => {
  const { page, errors, close } = await openProbePage(
    new URL("./fixtures/normalMap.ts", import.meta.url)
  );
  try {
    const plain = await render(page, {
      material: "lambert",
      light: [1, 0, 1],
      normal: false
    });
    assertUniform(plain, "faces without a normal atlas share one shade");

    const fromRight = await render(page, {
      material: "lambert",
      light: [1, 0, 1],
      normal: true
    });
    assert.ok(Math.abs(fromRight.flat - plain.flat) <= kTolerance);
    assertBrighter(fromRight, ["right", "flat", "left"]);

    const fromAbove = await render(page, {
      material: "lambert",
      light: [0, 1, 1],
      normal: true
    });
    assertBrighter(fromAbove, ["up", "flat", "down"]);
    assert.ok(
      Math.abs(fromRight.right - fromAbove.up) <= kTolerance &&
      Math.abs(fromRight.left - fromAbove.down) <= kTolerance,
      `tilts along u and v weigh the same in a wide atlas: ${JSON.stringify({ fromRight, fromAbove })}`
    );

    const standard = await render(page, {
      material: "standard",
      light: [1, 0, 1],
      normal: true
    });
    assertBrighter(standard, ["right", "flat", "left"]);

    const scaledOut = await render(page, {
      material: "lambert",
      light: [1, 0, 1],
      normal: true,
      normalScale: 0
    });
    assertUniform(scaledOut, "a zero normal scale keeps the geometric normal");
    assert.deepEqual(errors, []);
  }
  finally {
    await close();
  }
});
