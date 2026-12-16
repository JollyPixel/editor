// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  after,
  before,
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  FORCE_WEBGL,
  openProbePage,
  type ProbePage
} from "../../helpers/gpu/probePage.ts";
import type {
  ParityFrame,
  ParityOptions
} from "./fixtures/vertexPulling.ts";

// CONSTANTS
const kTolerance = 8;
const kFullShade = 1024;
const kScenes: Omit<ParityOptions, "forceWebGL" | "expanded">[] = [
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

describe("vertex pulling on the GPU", { timeout: 120_000 }, () => {
  let probe: ProbePage;

  before(async() => {
    probe = await openProbePage(
      new URL("./fixtures/vertexPulling.ts", import.meta.url)
    );
  });

  after(async() => {
    await probe?.close();
  });

  function renderBoth(
    scene: Omit<ParityOptions, "forceWebGL" | "expanded">
  ): Promise<[expanded: ParityFrame, pulled: ParityFrame]> {
    return probe.page.evaluate(async(options) => {
      const modulePath = "/probe.js";
      const { renderParityScene }: typeof import("./fixtures/vertexPulling.ts") =
        await import(modulePath);

      return [
        await renderParityScene({ ...options, expanded: true }),
        await renderParityScene({ ...options, expanded: false })
      ];
    }, { ...scene, forceWebGL: FORCE_WEBGL });
  }

  it("draws pulled chunks like their expanded face records", async() => {
    for (const scene of kScenes) {
      const [{ pixels: expanded }, { pixels: pulled }] = await renderBoth(scene);

      assert.deepEqual(probe.errors, []);
      assert.equal(pulled.length, expanded.length);
      assert.ok(new Set(expanded).size > 4, "the parity scene must not be blank");
      let worst = 0;
      for (let i = 0; i < expanded.length; i++) {
        worst = Math.max(worst, Math.abs(expanded[i] - pulled[i]));
      }
      assert.ok(worst <= kTolerance, `${JSON.stringify(scene)}: channels differ by up to ${worst}`);
    }
  });

  it("skips the faces turned away from the camera when indirect draws start at any face", async(context) => {
    const [expanded, pulled] = await renderBoth({ channel: "normal" });
    if (!pulled.drawsIndirect) {
      context.skip("the device lacks indirect-first-instance");

      return;
    }

    assert.deepEqual(probe.errors, []);
    assert.ok(
      pulled.triangles < expanded.triangles * 0.75,
      `pulled chunks drew ${pulled.triangles} of ${expanded.triangles} triangles`
    );
  });

  it("combines small meshes without changing the shaded frame", async(context) => {
    const [, directional] = await renderBoth({ channel: "lit" });
    if (!directional.drawsIndirect) {
      context.skip("the device lacks indirect-first-instance");

      return;
    }
    const [, combined] = await renderBoth({
      channel: "lit",
      singleDrawMaxFaces: 1024
    });

    assert.deepEqual(probe.errors, []);
    assert.ok(combined.calls > 0);
    assert.ok(combined.calls < directional.calls, `draws: ${combined.calls} vs ${directional.calls}`);
    assert.equal(combined.pixels.length, directional.pixels.length);
    assert.ok(combined.pixels.every(
      (value, index) => Math.abs(value - directional.pixels[index]) <= kTolerance
    ));
  });

  it("groups chunks across boundaries without changing lit pixels or shadows", async(context) => {
    const [, original] = await renderBoth({ channel: "lit", regions: "off" });
    const [, grouped] = await renderBoth({ channel: "lit", regions: "world" });

    assert.deepEqual(probe.errors, []);
    context.diagnostic(
      `draws ${original.calls} → ${grouped.calls}, triangles ${original.triangles} → ${grouped.triangles}`
    );
    assert.ok(grouped.calls > 0 && grouped.calls < original.calls);
    assert.equal(grouped.pixels.length, original.pixels.length);
    assert.ok(grouped.pixels.every(
      (value, index) => Math.abs(value - original.pixels[index]) <= kTolerance
    ));
  });

  it("keeps the AO shade of multisampled face edges within full light", async() => {
    const { pixels } = await probe.page.evaluate(async(options) => {
      const modulePath = "/probe.js";
      const { renderParityScene }: typeof import("./fixtures/vertexPulling.ts") =
        await import(modulePath);

      return renderParityScene(options);
    }, {
      forceWebGL: FORCE_WEBGL,
      expanded: false,
      channel: "shade",
      ambientOcclusion: true,
      multisampled: true
    } satisfies ParityOptions);

    assert.deepEqual(probe.errors, []);
    assert.ok(new Set(pixels).size > 4, "the parity scene must not be blank");
    const brightest = Math.max(...pixels);
    assert.ok(brightest <= kFullShade, `shade reaches ${brightest / kFullShade}`);
  });
});
