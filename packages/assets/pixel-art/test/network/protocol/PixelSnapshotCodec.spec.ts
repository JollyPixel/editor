// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  NormalMapConfig,
  PixelDocument
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  encodePixelSnapshot,
  loadPixelSnapshot,
  pixelWireSnapshot
} from "#src/network/protocol/PixelSnapshotCodec.ts";
import {
  BLUE,
  documentContent,
  pixelState,
  stackedRegion
} from "../../fixtures/commands.ts";

test("raw and PNG snapshots carry a whole document, and clear what they leave out", async() => {
  const state = pixelState({ x: 2, y: 1 });
  state.buffer.drawPixels([{ x: 1, y: 0 }], BLUE);
  state.uv.restore(stackedRegion("r1"));
  state.apply({ action: "palette-color-changed", metadata: { index: 9, color: { ...BLUE, a: 128 } } });
  state.apply({
    action: "uv-net-saved",
    metadata: { net: { id: "caps", name: "Caps", rows: [[["top", "bottom"]]] } }
  });
  state.apply({ action: "uv-net-default-changed", metadata: { id: "caps" } });
  state.apply({
    action: "normal-map-toggled",
    metadata: { config: NormalMapConfig.create({ strength: 3 }).toJSON() }
  });
  const blank = pixelState({ x: 2, y: 1 });
  blank.buffer.drawPixels([{ x: 1, y: 0 }], BLUE);
  const document = new PixelDocument({ size: { x: 1, y: 1 } });

  for (const snapshot of [pixelWireSnapshot(state), await encodePixelSnapshot(state)]) {
    await loadPixelSnapshot(document, snapshot);
    assert.deepEqual(documentContent(document), documentContent(state));

    const { size, pixels } = snapshot;
    await loadPixelSnapshot(document, { size, pixels, uvRegions: [] });
    assert.deepEqual(documentContent(document), documentContent(blank));
  }
});
