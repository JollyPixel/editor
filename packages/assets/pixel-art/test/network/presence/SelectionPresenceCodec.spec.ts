// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SelectionPresenceData } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  decodeSelectionPresence,
  encodeSelectionPresence
} from "#src/network/presence/SelectionPresenceCodec.ts";
import { gray } from "../../fixtures/commands.ts";

// CONSTANTS
const kMaxPixels = 1024;
const kRect = { x: -2, y: 0, width: 3, height: 3 };
const kSelected = { phase: "selected", rect: kRect } as const;
const kMask = [true, false, true, false, false, false, false, false, true];
const kFloating = {
  phase: "floating",
  sourceRect: kRect,
  liveRect: { ...kRect, x: 4 },
  pixels: kMask.map((_, index) => {
    return { r: index, g: 20, b: 30, a: index * 10 };
  }),
  mask: kMask,
  eraseColor: { ...gray(9), a: 0 },
  blankSource: false
} as const satisfies SelectionPresenceData;

test("every phase survives the wire byte for byte, with its mask packed in bits", () => {
  const states: SelectionPresenceData[] = [
    { phase: "creating", rect: kRect },
    { phase: "resizing", rect: { ...kRect, width: 99, height: 99 } },
    { ...kSelected, mask: kMask },
    { ...kSelected, mask: kMask.map(() => true) },
    { ...kFloating, phase: "moving", blankSource: true },
    kFloating
  ];
  for (const state of states) {
    assert.deepEqual(decodeSelectionPresence(encodeSelectionPresence(state), kMaxPixels), state, state.phase);
  }
  assert.deepEqual(encodeSelectionPresence({ ...kSelected, mask: kMask }), {
    ...kSelected,
    mask: new Uint8Array([0b101, 1])
  });
  assert.equal(encodeSelectionPresence(null), null);
});

test("a malformed or oversized payload decodes to nothing", () => {
  const preview = encodeSelectionPresence(kFloating);
  const { pixels: _pixels, ...withoutPixels } = kFloating;
  const unsafe = Number.MAX_SAFE_INTEGER;
  for (const payload of [
    null,
    "invalid",
    {},
    { phase: "unknown" },
    { phase: "creating" },
    { phase: "creating", rect: { ...kRect, x: unsafe } },
    { phase: "creating", rect: { ...kRect, y: unsafe } },
    { phase: "creating", rect: { ...kRect, x: "0" } },
    { ...kSelected },
    { ...kSelected, mask: "Aw==" },
    { ...kSelected, mask: new Uint8Array(2) },
    { ...kSelected, mask: new Uint8Array([1]) },
    { ...kSelected, mask: "full", rect: { ...kRect, x: 0.5 } },
    { ...kSelected, mask: "full", rect: { ...kRect, width: -3 } },
    { ...kSelected, mask: "full", rect: { ...kRect, width: 33, height: 33 } },
    withoutPixels,
    { ...preview, pixels: new Uint8Array(4) },
    { ...preview, mask: new Uint8Array(2) },
    { ...preview, eraseColor: { ...gray(0), r: 256 } },
    { ...preview, liveRect: { ...kRect, width: 9, height: 1 } },
    { ...preview, blankSource: "no" },
    { ...preview, blankSource: true }
  ]) {
    assert.equal(decodeSelectionPresence(payload, kMaxPixels), undefined, JSON.stringify(payload));
  }
});
