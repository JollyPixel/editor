// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { resizeHandleAt } from "#src/tools/uv/resizeHandles.ts";
import type {
  UVResizeHandle,
  UVResizeTarget
} from "#src/uv/region/layout/UVResizeTarget.ts";
import { makeViewport } from "../../helpers/overlay.ts";

// CONSTANTS
const kView = makeViewport(4, undefined, { x: 10, y: 10 });
const kRect = { x: 0, y: 0, width: 8, height: 8 };
const kEveryHandle: UVResizeHandle[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const kNetHandles: UVResizeHandle[] = ["e", "s"];

function target(
  init: Partial<UVResizeTarget> = {}
): UVResizeTarget {
  return {
    id: "r1",
    slot: null,
    rect: kRect,
    handles: kEveryHandle,
    ...init
  };
}

describe("resizeHandleAt", () => {
  test("finds the handle under a canvas point, leaving the middle and the outside", () => {
    const small = { ...kRect, width: 3, height: 3 };
    const cases: [string, UVResizeTarget, Record<string, UVResizeHandle | null>][] = [
      ["every handle", target(), {
        "42,42": "se",
        "8,11": "nw",
        "42,10": "ne",
        "10,42": "sw",
        "26,10": "n",
        "26,42": "s",
        "46,26": "e",
        "10,26": "w",
        "26,26": null,
        "60,26": null,
        "26,50": null
      }],
      ["smaller than the reach", target({ rect: small }), { "16,16": null, "21,16": "e" }],
      ["net face", target({ handles: kNetHandles }), {
        "41,39": "e",
        "39,41": "s",
        "44,44": null,
        "11,26": null,
        "26,11": null
      }]
    ];
    for (const [name, each, points] of cases) {
      for (const [point, expected] of Object.entries(points)) {
        const [x, y] = point.split(",").map(Number);
        const hit = resizeHandleAt([each], { x, y }, kView);
        assert.equal(hit?.handle ?? null, expected, `${name} at ${point}`);
      }
    }
  });

  test("resizes the face before a line two net faces share, from either side", () => {
    const net = [
      target({ handles: kNetHandles, slot: "front" }),
      target({ handles: kNetHandles, slot: "back", rect: { ...kRect, x: 8 } })
    ];
    for (const x of [41, 43]) {
      const hit = resizeHandleAt(net, { x, y: 26 }, kView);
      assert.deepEqual([hit?.id, hit?.slot, hit?.handle], ["r1", "front", "e"], `x ${x}`);
    }
  });

  test("prefers the target the point is inside of", () => {
    const targets = [target({ slot: "left", rect: { ...kRect, x: 9 } }), target({ slot: "right" })];
    assert.equal(resizeHandleAt(targets, { x: 40, y: 26 }, kView)?.slot, "right");
    assert.equal(resizeHandleAt(targets.reverse(), { x: 40, y: 26 }, kView)?.slot, "right");
  });
});
