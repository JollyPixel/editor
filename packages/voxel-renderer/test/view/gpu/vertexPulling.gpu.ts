// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  withProbe,
  type Probe
} from "../../helpers/gpu/probePage.ts";
import type {
  ParityFrame,
  ParityOptions
} from "./fixtures/vertexPulling.ts";

type Options = Parameters<Probe<ParityOptions, ParityFrame>>[0];

// CONSTANTS
const kTolerance = 8;
const kFullShade = 1024;
const kScenes: Options[] = [
  { channel: "uv" },
  { channel: "normal" },
  { channel: "shade", ambientOcclusion: true },
  { channel: "faceShade", ambientOcclusion: true },
  { channel: "lit", ambientOcclusion: true },
  { channel: "velocity" },
  { channel: "normal", view: "inside" },
  { channel: "normal", view: "below" },
  { channel: "normal", view: "orthographic" },
  { channel: "lit", view: "orthographic" }
];

function assertSamePixels(
  { pixels }: ParityFrame,
  { pixels: expected }: ParityFrame,
  message: string
): void {
  assert.equal(pixels.length, expected.length);
  assert.ok(new Set(expected).size > 4, "the parity scene must not be blank");
  const worst = pixels.reduce(
    (difference, value, index) => Math.max(difference, Math.abs(value - expected[index])),
    0
  );
  assert.ok(worst <= kTolerance, `${message}: channels differ by up to ${worst}`);
}

it("draws pulled chunks like their expanded face records on the GPU", {
  timeout: 120_000
}, (context) => withProbe<ParityOptions, ParityFrame>(
  new URL("./fixtures/vertexPulling.ts", import.meta.url),
  async(render) => {
    for (const scene of kScenes) {
      const expanded = await render({ ...scene, expanded: true });
      const pulled = await render(scene);
      assertSamePixels(pulled, expanded, JSON.stringify(scene));
      if (scene === kScenes[1] && pulled.drawsIndirect) {
        assert.ok(
          pulled.triangles < expanded.triangles * 0.75,
          `faces turned away are skipped: ${pulled.triangles} of ${expanded.triangles} triangles`
        );
      }
    }

    const multisampled = await render({
      channel: "shade",
      ambientOcclusion: true,
      multisampled: true
    });
    assert.ok(new Set(multisampled.pixels).size > 4, "the parity scene must not be blank");
    const brightest = Math.max(...multisampled.pixels);
    assert.ok(brightest <= kFullShade, `shade reaches ${brightest / kFullShade}`);

    const separate = await render({ channel: "lit", regions: "off" });
    const grouped = await render({ channel: "lit", regions: "world" });
    assertSamePixels(grouped, separate, "chunks grouped across boundaries");
    assert.ok(grouped.calls > 0 && grouped.calls < separate.calls);

    const directional = await render({ channel: "lit" });
    if (!directional.drawsIndirect) {
      context.diagnostic("the device lacks indirect-first-instance");

      return;
    }
    const combined = await render({ channel: "lit", singleDrawMaxFaces: 1024 });
    assertSamePixels(combined, directional, "small meshes combined");
    assert.ok(combined.calls > 0 && combined.calls < directional.calls);
  }
));
