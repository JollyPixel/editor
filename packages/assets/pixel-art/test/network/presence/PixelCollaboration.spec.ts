// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PixelCollaboration } from "#src/network/presence/PixelCollaboration.ts";
import {
  RED,
  stackedRegion
} from "../../fixtures/commands.ts";
import { createPixelArtCanvas } from "../../helpers/canvas.ts";
import {
  nextFrame,
  readCalls
} from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

test("a collaboration relays every preview both ways, sends no edit, and releases the canvas", async(t) => {
  const room = new MockRoom();
  const { manager: canvas } = createPixelArtCanvas();
  const cursors = t.mock.method(canvas.peerPresence.cursors, "set");
  const dragged: string[] = [];
  const collaboration = new PixelCollaboration({
    room,
    canvas,
    label: (_clientId, profile) => String(profile.username),
    color: () => "#abcdef",
    onRemoteUvDragging: (region) => dragged.push(region.id)
  });
  canvas.onCursorMove?.({ x: 1, y: 1 });
  canvas.onStrokeProgress?.([{ x: 1, y: 1, color: RED }]);
  canvas.document.paintPixels([{ x: 1, y: 1 }], RED);
  await nextFrame();

  assert.deepEqual(
    room.presencePatches.flatMap((patch) => Object.keys(patch)),
    ["selectionGhost", "cursor", "strokeGhost"]
  );
  assert.deepEqual(room.sent, []);

  const { id, color: _color, ...layout } = stackedRegion("region-A");
  room.seedPeer("peer-B", { profile: { username: "Bob" } });
  room.presents("peer-B", {
    cursor: { x: 0, y: 0 },
    uvGhost: { id, face: null, layout }
  });
  assert.deepEqual(readCalls(cursors), [
    ["peer-B", { pos: { x: 0, y: 0 }, color: "#abcdef", label: "Bob" }]
  ]);
  assert.deepEqual(dragged, ["region-A"]);

  collaboration.destroy();
  assert.deepEqual([canvas.onStrokeProgress, canvas.onCursorMove], [undefined, undefined]);
  canvas.destroy();
});
