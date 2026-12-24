// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LightFalloff } from "../../../src/view/lighting/LightFalloff.ts";
import {
  LIGHT_OPAQUE,
  packLight
} from "../../../src/view/lighting/packedLight.ts";

// CONSTANTS
const { WIDE, FOCUSED } = LightFalloff;

describe("LightFalloff", () => {
  it("fades from the source to level 0, the focused curve faster but brighter", () => {
    for (const falloff of [WIDE, FOCUSED]) {
      assert.equal(LightFalloff.fromName(falloff.name), falloff);
      assert.equal(falloff.brightness(15), 1);
      assert.equal(falloff.decodeTexel(packLight(15, 15, 15)), 0xffffffff);
      assert.equal(falloff.brightness(0), 0);
    }
    assert.equal(FOCUSED.name, "focused");
    for (const level of [14, 12, 8]) {
      assert.ok(FOCUSED.brightness(level) < WIDE.brightness(level), `level ${level}`);
    }
    assert.ok(FOCUSED.peak > WIDE.peak);
  });

  it("picks the tinted level whose brightness matches the colour share", () => {
    assert.deepEqual([0, 0.5, 1].map((share) => WIDE.tintedLevel(15, share)), [0, 11, 15]);
    const [picked, next] = [11, 12].map((level) => Math.abs(WIDE.brightness(level) - 0.5));
    assert.ok(picked < next);
  });

  it("maps a packed cell to an RGBA texel premultiplied by openness", () => {
    const bytes = new Uint8Array(new Uint32Array([
      WIDE.decodeTexel(packLight(15, 0, 0)),
      WIDE.decodeTexel(packLight(15, 15, 15) | LIGHT_OPAQUE)
    ]).buffer);
    assert.deepEqual([...bytes], [255, 0, 0, 255, 0, 0, 0, 0]);
  });
});
