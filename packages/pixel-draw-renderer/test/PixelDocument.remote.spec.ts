// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelCommand } from "#src/sync/PixelCommand.ts";
import { PixelBuffer } from "#src/buffer/PixelBuffer.ts";
import { PixelDocumentState } from "#src/sync/PixelDocumentState.ts";
import {
  BLUE,
  RED,
  rgba,
  WHITE
} from "./helpers/colors.ts";
import {
  createDocument,
  createPeers,
  pixelAt,
  stackedRegion
} from "./helpers/document/document.ts";

describe("PixelDocument remote commands", () => {
  test("a peer stroke is reported with its author, without echo or history", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    doc.paintPixels([{ x: 0, y: 0 }], RED);
    events.length = 0;
    let changed = 0;
    const changes: string[] = [];
    doc.on("changed", () => changed++);
    doc.on("change", (change) => changes.push(`${change.origin}:${change.clientId}`));

    doc.applyRemoteCommand({
      action: "stroke",
      metadata: { color: BLUE, positions: [{ x: 2, y: 3 }] }
    }, "peer");
    assert.deepEqual(changes, ["remote:peer"]);
    assert.equal(changed, 1);
    assert.deepEqual(events, []);

    doc.undo();
    assert.equal(doc.canUndo, false);
    assert.deepEqual(pixelAt(doc, 2, 3), rgba(BLUE));
  });

  test("a global fill is reported as a stroke over the pixels it filled", () => {
    const doc = createDocument();
    doc.paintPixels([{ x: 0, y: 0 }], RED);
    doc.paintPixels([{ x: 3, y: 3 }], BLUE);
    const written: unknown[] = [];
    doc.on("change", (change) => written.push(change.command));

    doc.applyRemoteCommand({
      action: "global-fill",
      metadata: { fromColor: BLUE, toColor: RED }
    });

    assert.deepEqual(written, [{
      action: "stroke",
      metadata: { color: RED, positions: [{ x: 3, y: 3 }] }
    }]);
  });

  test("a replayed pending command keeps the local history", () => {
    const doc = createDocument();
    const changes: string[] = [];
    doc.on("change", (change) => changes.push(change.origin));
    doc.paintPixels([{ x: 0, y: 0 }], RED);

    doc.replayPendingCommand({
      action: "stroke",
      metadata: { color: BLUE, positions: [{ x: 0, y: 0 }] }
    });

    assert.deepEqual(changes, ["local", "replay"]);
    assert.equal(doc.state.undoCount, 1);
  });

  test("only drawing commands fire draw-end", () => {
    const positions = [{ x: 0, y: 0 }];
    const commands: [PixelCommand, number][] = [
      [{ action: "stroke", metadata: { color: RED, positions } }, 1],
      [{ action: "select-edit", metadata: { positions, colors: [RED] } }, 1],
      [{ action: "global-fill", metadata: { fromColor: WHITE, toColor: RED } }, 1],
      [{ action: "resized", metadata: { size: { x: 2, y: 2 } } }, 0]
    ];
    for (const [command, expected] of commands) {
      const doc = createDocument();
      let drawEnds = 0;
      doc.on("draw-end", () => drawEnds++);
      doc.applyRemoteCommand(command);
      assert.equal(drawEnds, expected, command.action);
    }
  });

  test("a resize and a texture replacement apply without echo or reset", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    const order: string[] = [];
    doc.on("resized", (event) => order.push(`resized:${event.size.x}`));
    doc.on("replaced", (event) => order.push(`replaced:${event.size.x}`));
    doc.on("reset", () => order.push("reset"));

    doc.applyRemoteCommand({ action: "resized", metadata: { size: { x: 8, y: 2 } } });
    assert.deepEqual(doc.size(), { x: 8, y: 2 });
    doc.applyRemoteCommand({
      action: "texture-replaced",
      metadata: {
        size: { x: 2, y: 1 },
        pixels: new Uint8Array([10, 20, 30, 255, 100, 110, 120, 255])
      }
    });

    assert.deepEqual(pixelAt(doc, 0, 0), [10, 20, 30, 255]);
    assert.deepEqual(pixelAt(doc, 1, 0), [100, 110, 120, 255]);
    assert.deepEqual(order, ["resized:8", "replaced:2"]);
    assert.deepEqual(events, []);
  });

  test("a peer without overflow keeps a move another peer placed outside the texture", () => {
    const { local, peer } = createPeers();
    local.uv.overflow = 8;
    const region = local.uv.create({ width: 2, height: 2 });
    const rect = { x: -6, y: 5, width: 2, height: 2 };
    local.uv.move(region.id, rect);

    assert.deepEqual(peer.uv.get(region.id)?.bounds, rect);
  });

  test("a headless state applying a document's commands, undo included, ends the same", () => {
    const { local, peer } = createPeers();
    const state = new PixelDocumentState({
      buffer: new PixelBuffer({ size: { x: 4, y: 4 } })
    });
    peer.on("change", (change) => state.apply(change.command));

    const region = local.uv.create({ width: 2, height: 2 });
    local.uv.move(region.id, { x: 2, y: 2, width: 2, height: 2 });
    local.uv.applyState(region.id, "unfolded");
    local.uv.rotate(region.id, "cw");
    local.uv.mirror(region.id, "horizontal", "top");
    local.paintPixels([{ x: 1, y: 1 }], { r: 1, g: 2, b: 3, a: 255 });
    local.resize({ x: 3, y: 3 });
    const regions = [...local.uv].map((each) => each.toJSON());
    assert.deepEqual([...state.uv].map((each) => each.toJSON()), regions);

    for (let step = 0; step < 5; step++) {
      local.undo();
    }
    for (const { uv, buffer } of [peer, state]) {
      assert.deepEqual(buffer.pixels(), local.buffer.pixels());
      assert.deepEqual([...uv].map((each) => each.toJSON()), [...local.uv].map((each) => each.toJSON()));
    }
    assert.notDeepEqual([...local.uv].map((each) => each.toJSON()), regions);
  });

  test("a move naming a slot moves a stacked region whole", () => {
    const doc = createDocument();
    doc.uv.restore(stackedRegion("a"));
    const rect = { x: 1, y: 1, width: 2, height: 2 };
    doc.applyRemoteCommand({
      action: "uv-region-moved",
      metadata: { id: "a", face: "top", rect }
    });

    assert.deepEqual(doc.uv.get("a")?.bounds, rect);
  });
});

test("PixelDocument.runLocalRestore applies edits silently, nested or after a throw", () => {
  const events: PixelCommand[] = [];
  const doc = createDocument(events);
  doc.runLocalRestore(() => {
    doc.runLocalRestore(() => doc.resize({ x: 8, y: 8 }));
    doc.uv.create({ width: 2, height: 2 });
  });
  assert.deepEqual([doc.size(), [...doc.uv.regions].length], [{ x: 8, y: 8 }, 1]);
  assert.deepEqual([events, doc.canUndo], [[], false]);

  assert.throws(() => doc.runLocalRestore(() => {
    throw new Error("boom");
  }), /boom/);
  doc.uv.create({ width: 2, height: 2 });
  assert.deepEqual(events.map(({ action }) => action), ["uv-region-created"]);
});
