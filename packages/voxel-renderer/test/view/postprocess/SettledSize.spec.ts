// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SettledSize } from "../../../src/view/postprocess/SettledSize.ts";

// CONSTANTS
const kSettleFrames = 6;

function makeSize(): SettledSize {
  const size = new SettledSize();
  assert.equal(size.request(800, 600), true);

  return size;
}

function assertSize(
  { width, height }: SettledSize,
  expected: [number, number]
): void {
  assert.deepEqual([width, height], expected);
}

describe("SettledSize", () => {
  it("adopts the first request, and an immediate one, at once", () => {
    const size = makeSize();
    assertSize(size, [800, 600]);
    assert.equal(size.request(800, 600), false);
    assert.equal(size.request(64, 64, true), true);
    assertSize(size, [64, 64]);
  });

  it("adopts another request only once it held still long enough", () => {
    const size = makeSize();
    for (const width of [640, 641]) {
      for (let frame = 0; frame < kSettleFrames; frame++) {
        assert.equal(size.request(width, 600), false, `${width}, frame ${frame}`);
      }
    }
    assertSize(size, [800, 600]);
    assert.equal(size.request(641, 600), true);
    assertSize(size, [641, 600]);
  });
});
