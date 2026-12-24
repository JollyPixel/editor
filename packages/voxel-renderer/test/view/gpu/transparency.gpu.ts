// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  withProbe,
  type Probe
} from "../../helpers/gpu/probePage.ts";
import type { TransparencyProbeOptions } from "./fixtures/transparency.ts";

type Options = Parameters<Probe<TransparencyProbeOptions, number[]>>[0];
type Expected = number | number[];
type ProbeCase = [name: string, Options, front: Expected, back?: Expected];

// CONSTANTS
const kTolerance = 2;
const kGreen = [0, 255, 0];
const kFlat = { ambient: Math.PI, directional: 0 };
const kLit = { ambient: 1.3, directional: 2.25 };
const kCases: ProbeCase[] = [
  ["front surface", { alpha: 0.5, side: "front" }, 128],
  ["resize shared depth targets", { alpha: 0.5, resize: true }, 192],
  ["recover after draw failure", { alpha: 0.5, failDraw: true }, 192],
  ["both walls", { alpha: 0.5 }, 192],
  ["both walls without blending per attachment", { alpha: 0.5, attachmentBlending: false }, 192],
  ["downstream node reads the composite", { alpha: 0.5, tint: 0.5 }, 96],
  ["opaque MRT keeps the composite", { alpha: 0.5, normals: true, samples: 0 }, 192],
  ["both walls without multisampling", { alpha: 0.5, samples: 0 }, 192],
  ["opaque foreground rejects glass", { alpha: 0.5, count: 2, occluder: true }, kGreen],
  ["opaque foreground rejects glass without multisampling", {
    alpha: 0.5,
    count: 2,
    occluder: true,
    samples: 0
  }, kGreen],
  ["clears the glass once it is gone", {
    alpha: 0.5,
    side: "front",
    hideAfterFirstFrame: true
  }, 0],
  ["low alpha", { alpha: 0.02, side: "front" }, 5],
  ["opaque ignores texture alpha", { alpha: 0.02, mode: "opaque" }, 255],
  ["mask discards uncovered texels", { alpha: 0.02, mode: "mask" }, 0],
  ["culled chunk boundary", { alpha: 0.5, startZ: 3, count: 2, cull: true }, 192],
  ["chunk boundary", { alpha: 0.5, startZ: 3, count: 2, cull: false }, 223],
  ["culled separated cubes", { alpha: 0.5, count: 2, spacing: 2, cull: true }, 239],
  ["separated cubes", { alpha: 0.5, count: 2, spacing: 2, cull: false }, 239],
  ["interior behind mask hole", { alpha: 1, mode: "mask", hole: true }, 255],
  ["culled face against an opaque neighbour", {
    alpha: 1,
    mode: "mask",
    hole: true,
    backing: true,
    cull: true
  }, kGreen],
  ["face against an opaque neighbour", {
    alpha: 1,
    mode: "mask",
    hole: true,
    backing: true,
    cull: false
  }, 255],
  ["flat lighting keeps the authored gray", {
    alpha: 1,
    side: "front",
    gray: 188,
    lights: kFlat
  }, 128],
  ["flat lighting blends the authored gray", {
    alpha: 0.5,
    side: "front",
    gray: 188,
    lights: kFlat
  }, 64],
  ["lit gray follows the Lambert factor", {
    alpha: 1,
    side: "front",
    gray: 188,
    lights: kLit
  }, 91, 53],
  ["opaque texels of a blended surface hide the ones behind", {
    alpha: 1,
    count: 2,
    startZ: 3,
    colored: true,
    side: "front"
  }, [0, 0, 255], [255, 0, 0]]
];

it("composites voxel alpha on the GPU", {
  timeout: 120_000
}, () => withProbe<TransparencyProbeOptions, number[]>(
  new URL("./fixtures/transparency.ts", import.meta.url),
  async(render) => {
    for (const reverse of [false, true]) {
      for (const [name, options, front, back = front] of kCases) {
        const expected = [reverse ? back : front].flat();
        const pixel = await render({ ...options, reverse });
        assert.ok(
          [0, 1, 2].every(
            (channel) => Math.abs(pixel[channel] - expected[channel % expected.length]) <= kTolerance
          ),
          `${name} (reverse=${reverse}): expected ${expected}, received ${pixel}`
        );
      }

      const layered: Options = {
        alpha: 0.5,
        count: 2,
        startZ: 3,
        colored: true,
        side: "front",
        reverse
      };
      const pixel = await render(layered);
      const reordered = await render({ ...layered, reverseDrawOrder: true });
      const message = `both colors show whatever the draw order: ${pixel} vs ${reordered}`;
      assert.ok(pixel[0] > 60 && pixel[1] === 0 && pixel[2] > 60, message);
      assert.ok(
        [0, 1, 2].every((channel) => Math.abs(pixel[channel] - reordered[channel]) <= 1),
        message
      );
    }
  },
  (message) => message.type() === "error" || message.text().includes("not found on geometry")
));
