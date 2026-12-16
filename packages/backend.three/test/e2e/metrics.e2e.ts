// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import { bootRuntime } from "./support/runtime.ts";

test("captures the WebGL output quad once per presented frame", async({ page }) => {
  await bootRuntime(page, {
    runtime: {
      renderer: {
        webgpu: { forceWebGL: true }
      }
    },
    load: { skipLoadingScreen: true }
  });

  const result = await page.evaluate(async() => {
    const { runtime } = window.runtimeE2E;

    await runtime.frames(3);
    const capture = await runtime.captures.record(() => runtime.frames(6));

    return {
      calls: runtime.metrics.renderer.frame.drawCalls,
      passes: capture.spans
        .filter((span) => span.track === "Passes")
        .map((span) => span.args)
    };
  });

  expect(result.calls).toBe(1);
  expect(result.passes.length).toBeGreaterThan(1);

  for (const pass of result.passes) {
    expect(pass).toMatchObject({
      backend: "WebGL",
      frameDrawCalls: 1,
      outputDrawCalls: 1,
      unattributedDrawCalls: 0
    });
  }
});

test("records GPU pass times when the backend supports queries", async({ page }) => {
  await bootRuntime(page, {
    runtime: {
      renderer: {
        webgpu: { trackTimestamp: true }
      }
    },
    load: { skipLoadingScreen: true }
  });

  const result = await page.evaluate(async() => {
    const { runtime } = window.runtimeE2E;

    await runtime.frames(3);
    const capture = await runtime.captures.record(() => runtime.frames(24));

    return {
      enabled: runtime.passes.gpuTimed,
      gpuMetric: capture.metrics.some((metric) => metric.id === "gpuTime"),
      passes: capture.spans
        .filter((span) => span.track === "Passes")
        .map((span) => span.args)
    };
  });

  expect(result.passes.length).toBeGreaterThan(0);
  expect(result.passes[0]?.gpuRequested).toBe(1);
  expect(result.gpuMetric).toBe(result.enabled);
  expect(result.passes.some((pass) => typeof pass?.gpu === "number")).toBe(result.enabled);
});
