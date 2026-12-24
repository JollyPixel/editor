// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { mockAssetRoom } from "@jolly-pixel/asset-server/testing";
import { blankPixelDocument, pixelEdits } from "@jolly-pixel/asset.pixel-art/client";
import {
  encodePngPixels,
  NormalMapConfig,
  type PixelCommand
} from "@jolly-pixel/pixel-draw.renderer";
import {
  BlocksetDocument,
  type BlocksetDocumentCommand
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BLOCKSET_KIND,
  blocksetDocumentKind,
  BlocksetSyncClient,
  type BlocksetNetworkCommand,
  type BlocksetSnapshot
} from "#src/network/client.ts";
import { makeBlockDef, makeResolvedBlockDef } from "../../helpers/blocks.ts";
import { HEADER } from "../../helpers/commands.ts";

// CONSTANTS
const kPixel = [9, 8, 7, 255];
const kBlack = [0, 0, 0, 255];
const kStroke: Extract<PixelCommand, { action: "stroke"; }> = {
  action: "stroke",
  metadata: {
    color: { r: 0, g: 0, b: 0, a: 255 },
    positions: [{ x: 0, y: 0 }]
  }
};

function snapshot(): BlocksetSnapshot {
  return {
    tileSize: 8,
    pixels: {
      size: { x: 1, y: 1 },
      pixels: new Uint8Array(kPixel),
      uvRegions: []
    },
    blocks: [makeResolvedBlockDef(2, "slope")],
    materialGroups: [{ id: "gold", metalness: 1 }]
  };
}

function harness() {
  const room = mockAssetRoom<BlocksetNetworkCommand, BlocksetSnapshot>();
  const synced = blocksetDocumentKind().syncDocument(room).document;

  return {
    room,
    synced,
    pixels: synced.pixels,
    blockset: synced.blockset,
    pixel: () => [...synced.pixels.buffer.samplePixel(0, 0)],
    load: (data = snapshot()) => room.receive({ type: "snapshot", data }),
    receive: (
      command: PixelCommand | BlocksetDocumentCommand,
      clientId = "client-B"
    ) => room.receive({
      type: "command",
      data: { ...HEADER, clientId, ...command } as BlocksetNetworkCommand
    })
  };
}

describe("SyncedBlockset", () => {
  it("loads a snapshot into the pixels and the document, then is ready", () => {
    const { room, synced, blockset, pixels, pixel, load } = harness();

    assert.equal(synced.loaded, false);
    load();

    assert.equal(synced.loaded, true);
    assert.deepEqual(pixels.size(), { x: 1, y: 1 });
    assert.deepEqual(pixel(), kPixel);
    assert.equal(blockset.tileSize, 8);
    assert.equal(blockset.blocks.get(2)?.shapeId, "slope");
    assert.equal(blockset.materialGroups.get("gold")?.metalness, 1);
    assert.equal(room.sent.length, 0);
  });

  it("loads neither half of a snapshot holding an invalid block", () => {
    const { pixels, blockset, load } = harness();
    const size = pixels.size();

    assert.throws(
      () => load({ ...snapshot(), blocks: [makeResolvedBlockDef(0x10000, "cube")] }),
      RangeError
    );
    assert.deepEqual(pixels.size(), size);
    assert.equal(blockset.blocks.size, 0);
  });

  it("loads PNG pixels before the commands that follow the snapshot", async() => {
    const { synced, blockset, pixel, load, receive } = harness();
    const { pixels, ...document } = snapshot();

    load({
      ...document,
      pixels: {
        ...pixels,
        pixels: await encodePngPixels(new Uint8ClampedArray(kPixel), pixels.size)
      }
    });
    receive({ action: "block-removed", blockId: 2 });
    assert.equal(synced.loaded, false);
    await synced.ready;

    assert.deepEqual(pixel(), kPixel);
    assert.equal(blockset.blocks.has(2), false);
  });

  it("sends local pixel and document edits with one seq", () => {
    const { room, pixels, blockset, load } = harness();
    load();

    pixelEdits(pixels).applyStep(kStroke, 7);
    blockset.defineBlock(makeBlockDef(3, "cube"));
    blockset.resizeTiles(16);

    assert.deepEqual(
      room.sent.map(({ action, seq, clientId, basis }) => [action, seq, clientId, basis]),
      [
        ["stroke", 1, "client-A", 7],
        ["block-defined", 2, "client-A", undefined],
        ["tile-size-updated", 3, "client-A", undefined]
      ]
    );
  });

  it("applies a peer's commands without echoing them, and ignores its own echo", () => {
    const { room, pixels, blockset, pixel, load, receive } = harness();
    const { pixels: pixelSnapshot, ...document } = snapshot();
    const normalMap = NormalMapConfig.create().toJSON();
    load({ ...document, pixels: { ...pixelSnapshot, normalMap } });
    assert.deepEqual(pixels.normalMap?.toJSON(), normalMap);

    receive({ action: "block-removed", blockId: 2 }, "client-A");
    assert.equal(blockset.blocks.has(2), true);

    receive(kStroke);
    receive({ action: "normal-map-toggled", metadata: { config: null } });
    receive({ action: "block-removed", blockId: 2 });

    assert.deepEqual(pixel(), kBlack);
    assert.equal(pixels.normalMap, null);
    assert.equal(blockset.blocks.has(2), false);
    assert.equal(room.sent.length, 0);
  });

  it("answers each step from the room: confirmed on its echo, refused by a correction", () => {
    const { room, synced, load } = harness();
    load();
    const answered: unknown[] = [];
    const unsubscribers = (["confirmed", "refused"] as const).map(
      (event) => synced.receipts.subscribe(event, (step) => answered.push([event, step]))
    );

    const defined = synced.applyStep({
      action: "block-defined",
      block: makeResolvedBlockDef(3, "cube")
    });
    const painted = synced.applyStep(kStroke);
    const removed = synced.applyStep({ action: "block-removed", blockId: 2 });
    for (const data of room.sent.slice(0, 2)) {
      room.receive({ type: "command", data });
    }
    room.receive({
      type: "correction",
      data: {
        ...HEADER,
        clientId: "client-B",
        action: "block-defined",
        block: makeResolvedBlockDef(2, "slope")
      },
      acks: { "client-A": 3 },
      refused: 3
    });

    assert.ok(defined && painted && removed);
    assert.deepEqual(answered, [["confirmed", defined], ["confirmed", painted], ["refused", removed]]);

    for (const unsubscribe of unsubscribers) {
      unsubscribe();
    }
    synced.applyStep({ action: "block-removed", blockId: 3 });
    room.receive({ type: "command", data: room.sent[3] });
    assert.equal(answered.length, 3);
  });

  it("applies no document step the blockset cannot take", () => {
    const { room, synced, load } = harness();
    load();

    assert.equal(synced.applyStep({ action: "block-removed", blockId: 9 }), null);
    assert.equal(room.sent.length, 0);
  });

  it("rebases pending edits under a peer's, and resyncs a pending reorder", () => {
    const { room, synced, blockset, pixel, load, receive } = harness();
    load();

    synced.applyStep(kStroke);
    blockset.defineBlock(makeBlockDef(3, "cube"));
    receive({ action: "block-defined", block: makeResolvedBlockDef(3, "slope") });
    receive({ action: "block-defined", block: makeResolvedBlockDef(4, "slope") });

    assert.deepEqual(pixel(), kBlack);
    assert.deepEqual(
      Array.from(blockset.blocks, ({ id, shapeId }) => [id, shapeId]),
      [[2, "slope"], [3, "cube"], [4, "slope"]]
    );
    assert.equal(room.resyncs, 0);

    blockset.applyCommand({ action: "block-moved", blockId: 3, toIndex: 0 });
    receive({ action: "block-removed", blockId: 2 });
    assert.equal(room.resyncs, 1);
  });

  it("stops forwarding and listening once disposed", () => {
    const { room, synced, blockset, load } = harness();
    load();

    synced.dispose();
    blockset.defineBlock(makeBlockDef(3, "cube"));
    synced.applyStep(kStroke);
    room.receive({ type: "snapshot", data: snapshot() });

    assert.equal(room.sent.length, 0);
    assert.equal(blockset.blocks.has(3), true);
    assert.equal(blocksetDocumentKind().kind, BLOCKSET_KIND);
  });

  it("a destroyed client lets go of a document that outlives it", () => {
    const pixels = blankPixelDocument();
    const blockset = new BlocksetDocument();
    const room = mockAssetRoom<BlocksetNetworkCommand, BlocksetSnapshot>();

    new BlocksetSyncClient({ room, pixels, blockset }).destroy();
    blockset.defineBlock(makeBlockDef(3, "cube"));

    assert.equal(room.sent.length, 0);
  });
});
