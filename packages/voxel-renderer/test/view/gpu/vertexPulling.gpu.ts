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
import type { ParityOptions } from "./fixtures/vertexPulling.ts";

// CONSTANTS
const kTolerance = 8;
const kFullShade = 1024;
const kScenes: Omit<ParityOptions, "forceWebGL" | "expanded">[] = [
  { channel: "uv" },
  { channel: "normal" },
  { channel: "shade", ambientOcclusion: true },
  { channel: "faceShade", ambientOcclusion: true },
  { channel: "lit", ambientOcclusion: true },
  { channel: "velocity" }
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

  it("draws pulled chunks like their expanded face records", async() => {
    for (const scene of kScenes) {
      const [expanded, pulled] = await probe.page.evaluate(async(options) => {
        const modulePath = "/probe.js";
        const { renderParityScene }: typeof import("./fixtures/vertexPulling.ts") =
          await import(modulePath);

        return [
          await renderParityScene({ ...options, expanded: true }),
          await renderParityScene({ ...options, expanded: false })
        ];
      }, { ...scene, forceWebGL: FORCE_WEBGL });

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

  it("keeps the AO shade of multisampled face edges within full light", async() => {
    const pixels = await probe.page.evaluate(async(options) => {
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
