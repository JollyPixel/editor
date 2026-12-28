// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FoldedAsset } from "@jolly-pixel/asset-server/testing";
import { PIXEL_COMMAND_ACTIONS } from "@jolly-pixel/asset.pixel-art/client";
import { SchemaParser } from "@jolly-pixel/network";
import { decodePngPixels, NormalMapConfig } from "@jolly-pixel/pixel-draw.renderer";
import { BLOCKSET_DOCUMENT_COMMAND_ACTIONS } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BLOCKSET_COMMAND,
  BLOCKSET_EXTENSION,
  BLOCKSET_KIND,
  blocksetAssetKind,
  createBlocksetFile,
  encodeBlocksetFile
} from "#src/index.ts";
import { blocksetSnapshotSchema } from "#src/network/blockset/BlocksetCommand.schema.ts";
import type {
  BlocksetNetworkCommand,
  BlocksetSnapshot
} from "#src/network/blockset/types.ts";
import { makeBlockDef, makeResolvedBlockDef } from "../helpers/blocks.ts";
import { HEADER } from "../helpers/commands.ts";

// CONSTANTS
const kNormalMap = NormalMapConfig.create();
const kStroke: BlocksetNetworkCommand = {
  ...HEADER,
  action: "stroke",
  metadata: {
    color: { r: 0, g: 0, b: 0, a: 255 },
    positions: [{ x: 1, y: 1 }]
  }
};
const kNormalMapToggled: BlocksetNetworkCommand = {
  ...HEADER,
  action: "normal-map-toggled",
  metadata: { config: kNormalMap.toJSON() }
};

function blockDefined(
  id: number,
  header: Partial<typeof HEADER> = {}
): BlocksetNetworkCommand {
  return {
    ...HEADER,
    ...header,
    action: "block-defined",
    block: makeResolvedBlockDef(id, "slope")
  };
}

function seeded() {
  return new FoldedAsset(blocksetAssetKind()).load(encodeBlocksetFile(createBlocksetFile({
    tileSize: 8,
    size: { x: 16, y: 16 },
    blocks: [makeBlockDef(1, "cube")],
    materialGroups: [{ id: "gold", metalness: 1 }]
  })));
}

describe("blocksetAssetKind", () => {
  test("claims .blockset.json paths and the pixel and blockset command stream", () => {
    const handler = blocksetAssetKind();

    assert.equal(handler.kind, BLOCKSET_KIND);
    assert.deepEqual(Object.keys(handler.extensions), [BLOCKSET_EXTENSION]);
    assert.equal(handler.dependencies, undefined);
    assert.equal(handler.commands?.eventType, BLOCKSET_COMMAND);
    assert.deepEqual(
      handler.commands.protocol.events.toSorted(),
      [...PIXEL_COMMAND_ACTIONS, ...BLOCKSET_DOCUMENT_COMMAND_ACTIONS].toSorted()
    );
  });

  test("creates a blank blockset at the configured size", () => {
    const { state } = new FoldedAsset(blocksetAssetKind({
      tileSize: 16,
      defaultGrid: { x: 2, y: 1 }
    }));

    assert.equal(state.document.tileSize, 16);
    assert.deepEqual(state.pixels.buffer.size(), { x: 32, y: 16 });
    assert.equal(state.document.blocks.size, 0);
  });

  test("a load fills the blockset and a delete empties it, keeping its sizes", () => {
    const asset = seeded();
    const { document, pixels } = asset.state;

    assert.deepEqual(pixels.buffer.size(), { x: 16, y: 16 });
    assert.equal(document.tileSize, 8);
    assert.equal(document.blocks.get(1)?.shapeId, "cube");
    assert.equal(document.materialGroups.get("gold")?.metalness, 1);

    asset.command(kStroke).command(kNormalMapToggled).delete();

    assert.deepEqual(asset.state.pixels.buffer.size(), { x: 16, y: 16 });
    assert.deepEqual(asset.state.pixels.buffer.pixels(), new Uint8ClampedArray(16 * 16 * 4));
    assert.equal(asset.state.pixels.normalMap, null);
    assert.equal(document.tileSize, 8);
    assert.equal(document.blocks.size, 0);
    assert.equal(document.materialGroups.size, 0);
  });

  test("pixel, normal map and document commands fold and survive serialization", async() => {
    const zone = { regionId: "block-1", settings: { strength: 4 } };
    const asset = seeded()
      .command(kStroke)
      .command(kNormalMapToggled)
      .command({ ...HEADER, action: "normal-map-zone-set", metadata: { zone, index: 0 } })
      .command(blockDefined(3))
      .command({ ...HEADER, action: "tile-size-updated", tileSize: 16 });

    const { document, pixels } = (await asset.reloaded()).state;

    assert.deepEqual(pixels.buffer.samplePixel(1, 1), [0, 0, 0, 255]);
    assert.deepEqual(pixels.normalMap?.toJSON(), kNormalMap.withZone(zone).toJSON());
    assert.equal(document.tileSize, 16);
    assert.deepEqual(
      Array.from(document.blocks, ({ id, shapeId }) => [id, shapeId]),
      [[1, "cube"], [3, "slope"]]
    );
  });

  test("folds a past texture replacement stored as base64", () => {
    const { state } = seeded().command({
      ...HEADER,
      action: "texture-replaced",
      metadata: { size: { x: 1, y: 1 }, pixels: "CQgH/w==" }
    });

    assert.deepEqual([...state.pixels.buffer.pixels()], [9, 8, 7, 255]);
  });

  test("ignores a command payload the protocol rejects", () => {
    const { state } = seeded()
      .command({ ...HEADER, action: "block-defined", block: { id: "3" } })
      .command(null);

    assert.deepEqual(Array.from(state.document.blocks, ({ id }) => id), [1]);
  });

  test("live() snapshots the document and its pixels, encoded as a PNG when asked", async() => {
    const asset = seeded().command(kStroke).command(kNormalMapToggled);
    const live = asset.live();

    const { pixels: plain, ...plainFields } = live.snapshot() as BlocksetSnapshot;
    const encoded = await live.encodeSnapshot?.() as BlocksetSnapshot;
    const { pixels, ...fields } = encoded;

    assert.ok(new SchemaParser(blocksetSnapshotSchema).parse(encoded).ok);
    assert.deepEqual(plainFields, asset.state.document.toJSON());
    assert.deepEqual(fields, plainFields);
    assert.deepEqual([plain.size, pixels.size], [{ x: 16, y: 16 }, { x: 16, y: 16 }]);
    assert.deepEqual(plain.normalMap, kNormalMap.toJSON());
    assert.deepEqual(pixels.normalMap, kNormalMap.toJSON());
    assert.ok(!(pixels.pixels instanceof Uint8Array));
    assert.deepEqual(
      [...await decodePngPixels(pixels.pixels, pixels.size)],
      [...asset.state.pixels.buffer.pixels()]
    );
  });

  test("live() arbitrates a block collision by timestamp", () => {
    const live = seeded().live();
    live.arbitrate(blockDefined(3, { timestamp: 2_000 }))?.commit?.();

    assert.equal(live.arbitrate(blockDefined(3, { clientId: "late" })), null);
    assert.notEqual(live.arbitrate(blockDefined(4, { clientId: "late" })), null);
  });

  test("live() corrects a refused stroke in place and leaves block commands to a snapshot", () => {
    const asset = seeded();
    const { correct } = asset.live();

    const correction = correct?.(kStroke, null);

    assert.equal(correction?.action, "select-edit");
    assert.deepEqual(correction.metadata, {
      xy: [1, 1],
      rgba: [...asset.state.pixels.buffer.samplePixel(1, 1)]
    });
    assert.equal(correct?.(blockDefined(3), null), null);
  });
});
