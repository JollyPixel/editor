// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  packPixelEvent,
  unpackColors,
  unpackPixelCommand,
  unpackPositions
} from "#src/network/protocol/PixelWireCodec.ts";
import { upcastPixelCommand } from "#src/network/protocol/upcastPixelCommand.ts";
import {
  command,
  gray,
  packed,
  wholeCanvasCommands
} from "../../fixtures/commands.ts";

test("strokes and select-edits unpack to their original form; other commands pass as is", () => {
  const stroke = command("stroke", {
    color: gray(1),
    positions: [{ x: 0, y: 1 }, { x: 2, y: 3 }]
  });
  const selectEdit = command("select-edit", {
    positions: [{ x: 4, y: 5 }],
    colors: [gray(6)]
  });
  assert.deepEqual(packed(stroke).metadata, { color: gray(1), xy: [0, 1, 2, 3] });
  assert.deepEqual(packed(selectEdit).metadata, { xy: [4, 5], rgba: [6, 6, 6, 255] });
  for (const each of [stroke, selectEdit]) {
    assert.deepEqual(unpackPixelCommand(packed(each)), each);
    assert.deepEqual(unpackPixelCommand(each), each, "stored in the unpacked form");
  }
  for (const other of wholeCanvasCommands()) {
    assert.equal(packPixelEvent(other), other);
    assert.equal(unpackPixelCommand(other), other);
  }
});

test("a trailing coordinate or partial color is dropped", () => {
  assert.deepEqual(unpackPositions([1, 2, 3]), [{ x: 1, y: 2 }]);
  assert.deepEqual(unpackColors([1, 2, 3, 4, 5]), [{ r: 1, g: 2, b: 3, a: 4 }]);
});

test("upcastPixelCommand decodes the base64 pixels of a stored replacement only", () => {
  const stored = command("texture-replaced", {
    size: { x: 1, y: 1 },
    pixels: new Uint8Array([1, 2, 3, 255])
  });
  const legacy = { ...stored, metadata: { ...stored.metadata, pixels: "AQID/w==" } };
  assert.deepEqual(upcastPixelCommand(legacy), stored);

  for (const kept of [
    stored,
    command("resized", { size: { x: 1, y: 1 } }),
    { ...legacy, metadata: { ...legacy.metadata, pixels: "not base64!" } },
    { ...legacy, metadata: null },
    null,
    "stroke"
  ]) {
    assert.equal(upcastPixelCommand(kept), kept, JSON.stringify(kept));
  }
});
