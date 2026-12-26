// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { resolveRendererSettings } from "../../../src/rendering/ThreeRenderer.ts";

describe("Systems.Rendering.resolveRendererSettings", () => {
  const webgpu = { antialias: true, alpha: true, powerPreference: "high-performance" } as const;

  test("should resolve the default settings", () => {
    assert.deepStrictEqual(resolveRendererSettings({}, 1), {
      webgpu,
      pixelRatio: 1,
      adaptivePixelRatio: true,
      shadows: { enabled: false, type: THREE.PCFShadowMap },
      outputColorSpace: THREE.SRGBColorSpace,
      toneMapping: THREE.NeutralToneMapping,
      toneMappingExposure: 1.25
    });
  });

  test("should cap the device pixel ratio unless the options set it", () => {
    for (const [output, device, pixelRatio, adaptivePixelRatio] of [
      [{}, 3, 2, true],
      [{}, 1.5, 1.5, true],
      [{ maxPixelRatio: 1 }, 3, 1, false],
      [{ pixelRatio: 4 }, 1, 4, false]
    ] as const) {
      assert.partialDeepStrictEqual(
        resolveRendererSettings({ output }, device),
        { pixelRatio, adaptivePixelRatio }
      );
    }
  });

  test("should keep every option the caller sets", () => {
    const context = { antialias: false, logarithmicDepthBuffer: true, stencil: false };
    const output = {
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1,
      outputColorSpace: THREE.LinearSRGBColorSpace
    };
    const settings = resolveRendererSettings({ webgpu: context, output }, 1);

    assert.deepStrictEqual(settings.webgpu, { ...webgpu, ...context });
    assert.partialDeepStrictEqual(settings, output);
    for (const [shadows, type] of [
      [{}, THREE.PCFShadowMap],
      [{ type: THREE.BasicShadowMap }, THREE.BasicShadowMap]
    ] as const) {
      assert.deepStrictEqual(
        resolveRendererSettings({ output: { shadows } }, 1).shadows,
        { enabled: true, type }
      );
    }
  });
});
