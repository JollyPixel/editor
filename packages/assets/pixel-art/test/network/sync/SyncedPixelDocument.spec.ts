// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  pixelArtDocumentKind,
  SyncedPixelDocument
} from "#src/network/sync/SyncedPixelDocument.ts";
import {
  command,
  RED
} from "../../fixtures/commands.ts";
import { MockRoom } from "../../helpers/room.ts";

test("a synced document is ready on its first snapshot, then sends and applies until disposed", async() => {
  const kind = pixelArtDocumentKind({ maxSize: 64 });
  assert.equal(kind.kind, "pixelart");
  const room = new MockRoom({ clientId: "client-A" });
  const synced = kind.syncDocument(room);
  assert.ok(synced instanceof SyncedPixelDocument);
  const { document } = synced;
  assert.equal(document.buffer.maxSize, 64);
  assert.deepEqual(document.size(), { x: 1, y: 1 });

  let settled = false;
  void synced.ready.then(() => {
    settled = true;
  });
  await setImmediate();
  assert.equal(settled, false);
  room.deliverSnapshot({ size: { x: 4, y: 4 } });
  await synced.ready;
  assert.deepEqual(document.size(), { x: 4, y: 4 });

  document.paintPixels([{ x: 1, y: 1 }], RED);
  room.deliverCommand(command(
    "stroke",
    { color: RED, positions: [{ x: 2, y: 2 }] },
    { clientId: "client-B" }
  ));
  assert.deepEqual(room.sent.map((sent) => sent.action), ["stroke"]);
  assert.deepEqual(document.buffer.samplePixel(2, 2), [255, 0, 0, 255]);

  synced.dispose();
  document.paintPixels([{ x: 0, y: 0 }], RED);
  room.deliverSnapshot({ size: { x: 8, y: 8 } });
  assert.equal(room.sent.length, 1);
  assert.deepEqual(document.size(), { x: 4, y: 4 });
});
