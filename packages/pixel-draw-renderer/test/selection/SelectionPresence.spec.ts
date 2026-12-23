// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SelectionPresence,
  type SelectionPresenceData
} from "#src/selection/SelectionPresence.ts";

test("SelectionPresence owns its data and returns independent snapshots", () => {
  const data = {
    phase: "floating",
    sourceRect: { x: -1, y: 0, width: 1, height: 1 },
    liveRect: { x: -1, y: 0, width: 1, height: 1 },
    mask: [true] as boolean[],
    pixels: [{ r: 10, g: 20, b: 30, a: 0 }],
    eraseColor: { r: 1, g: 2, b: 3, a: 128 },
    blankSource: false
  } satisfies SelectionPresenceData;
  const expected = structuredClone(data);
  const presence = new SelectionPresence(data);

  for (const exposed of [data, presence.toJSON() as typeof data]) {
    exposed.sourceRect.x = 9;
    exposed.liveRect.y = 8;
    exposed.pixels[0].r = 255;
    exposed.eraseColor.a = 255;
    exposed.mask.fill(false);

    assert.deepEqual(presence.toJSON(), expected);
  }
});

test("SelectionPresence rejects invalid geometry, sparse content and inconsistent masks", () => {
  const rect = { x: 0, y: 0, width: 2, height: 1 };
  const color = { r: 0, g: 0, b: 0, a: 0 };
  const selected = { phase: "selected", rect, mask: [true, true] };
  const floating = {
    phase: "floating",
    sourceRect: rect,
    liveRect: rect,
    mask: [true, true],
    pixels: [color, color],
    eraseColor: color,
    blankSource: false
  };
  for (const data of [selected, floating, { phase: "creating", rect }]) {
    assert.deepEqual(SelectionPresence.parse(data)?.toJSON(), data);
  }

  for (const data of [
    null,
    { rect },
    { phase: "unknown", rect },
    { phase: "creating" },
    { ...selected, mask: [true] },
    { ...selected, mask: [false, false] },
    { ...selected, mask: Object.assign([], { 0: true, length: 2 }) },
    { ...selected, rect: { ...rect, x: 0.5 } },
    { ...selected, rect: { ...rect, width: 0 }, mask: [] },
    { ...floating, blankSource: true },
    { ...floating, sourceRect: { ...rect, x: 0.5 } },
    { ...floating, eraseColor: { ...color, a: 256 } },
    { ...floating, liveRect: { ...rect, width: 1, height: 2 } },
    { ...floating, pixels: [color] },
    { ...floating, pixels: Object.assign([], { length: 2 }) }
  ]) {
    assert.equal(SelectionPresence.parse(data), null, JSON.stringify(data));
  }
});
