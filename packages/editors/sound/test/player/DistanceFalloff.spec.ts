// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { DistanceFalloff } from "#src/player/spatial/DistanceFalloff.ts";

type Spatial = Partial<Systems.SoundSpatialSettings>;

// CONSTANTS
const kLinear: Spatial = {
  distanceModel: "linear",
  maxDistance: 11
};
const kExponential: Spatial = {
  distanceModel: "exponential",
  refDistance: 2,
  rolloffFactor: 2
};

function falloff(
  spatial: Spatial
): DistanceFalloff {
  return new DistanceFalloff({
    ...Systems.SOUND_SPATIAL_DEFAULTS,
    ...spatial
  });
}

describe("DistanceFalloff", () => {
  test("gives the volume at a distance", () => {
    for (const [title, spatial, distance, gain] of [
      ["full volume inside the ref distance", {}, 0.5, 1],
      ["inverse divides by the distance", {}, 4, 0.25],
      ["inverse is silent with a ref distance of 0", { refDistance: 0 }, 4, 0],
      ["linear fades evenly down to the max distance", kLinear, 6, 0.5],
      ["linear stays silent past the max distance", kLinear, 50, 0],
      ["linear caps the rolloff at 1", { ...kLinear, rolloffFactor: 3 }, 6, 0.5],
      ["linear is silent when both distances match", { ...kLinear, maxDistance: 1 }, 1, 0],
      ["exponential fades by a power of the distance", kExponential, 4, 0.25]
    ] as [string, Spatial, number, number][]) {
      assert.equal(falloff(spatial).gain(distance), gain, title);
    }
  });

  test("finds the distance of a volume", () => {
    for (const [title, spatial, gain, distance] of [
      ["inverse", {}, 0.25, 4],
      ["linear", kLinear, 0.5, 6],
      ["exponential", kExponential, 0.25, 4],
      ["full volume, linear", kLinear, 1, 1],
      ["full volume, exponential", kExponential, 1, 2],
      ["under the linear floor", { ...kLinear, rolloffFactor: 0.5 }, 0.25, Infinity],
      ["a rolloff of 0 never fades", { rolloffFactor: 0 }, 0.5, Infinity]
    ] as [string, Spatial, number, number][]) {
      assert.equal(falloff(spatial).distanceAt(gain), distance, title);
    }
  });

  test("reaches the linear max distance, or a few ref distances when the sound never fades", () => {
    assert.equal(falloff({ ...kLinear, maxDistance: 30 }).reach(), 30);
    assert.equal(falloff({ refDistance: 5, rolloffFactor: 0 }).reach(), 20);
    assert.equal(falloff({ ...kLinear, maxDistance: 5_000 }).reach(), 1_000);
  });
});
