// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import {
  ASSET_CREATED,
  ASSET_DELETED,
  foldAssetEvent,
  InvalidAssetFileError
} from "@jolly-pixel/asset-server";
import { LiveAssetRoom } from "@jolly-pixel/asset-server/testing";
import { SchemaParser } from "@jolly-pixel/network";
import {
  createPixelArtFile,
  decodePngPixels,
  encodePngPixels,
  serializePixelDocument
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  PIXEL_ART_COMMAND,
  PIXEL_ART_EXTENSION,
  PIXEL_ART_KIND,
  pixelArtAssetKind,
  PixelArtState
} from "#src/index.ts";
import type { PixelWireSnapshot } from "#src/network/protocol/types.ts";
import {
  BLUE,
  command,
  packed,
  RED,
  stackedRegion
} from "../fixtures/commands.ts";

// CONSTANTS
const kSize = { x: 4, y: 3 };
const kPixel = { x: 1, y: 1 };
const kRedBytes = [255, 0, 0, 255];
const kStroke = command("stroke", { color: RED, positions: [kPixel] });

function event(
  eventType: string,
  eventData: unknown
): EventStore.Event {
  return {
    eventId: 1,
    assetType: PIXEL_ART_KIND,
    assetId: "asset-1",
    eventType,
    eventData,
    eventVersion: 1,
    actor: { type: "user", id: "u1" },
    createdAt: new Date(0).toISOString()
  } as EventStore.Event;
}

function created(
  data: Uint8Array
): EventStore.Event {
  return event(ASSET_CREATED, {
    path: "a.pixelart",
    kind: PIXEL_ART_KIND,
    hash: "h1",
    size: data.byteLength,
    content: { type: "inline", data }
  });
}

function editedState(): PixelArtState {
  const state = new PixelArtState(kSize);
  state.document.buffer.drawPixels([kPixel], RED);
  state.document.uv.restore(stackedRegion("r1"));
  state.document.apply({ action: "palette-color-changed", metadata: { index: 0, color: BLUE } });

  return state;
}

describe("pixelArtAssetKind", () => {
  test("claims .pixelart files, and creates a 32×32 texture unless told otherwise", () => {
    const handler = pixelArtAssetKind();
    assert.equal(handler.kind, PIXEL_ART_KIND);
    assert.deepEqual(Object.keys(handler.extensions), [PIXEL_ART_EXTENSION]);
    assert.deepEqual(handler.create("a").document.buffer.size(), { x: 32, y: 32 });
    assert.deepEqual(
      pixelArtAssetKind({ defaultSize: kSize }).create("a").toJSON(),
      { ...createPixelArtFile(kSize), pixels: new PixelArtState(kSize).toJSON().pixels }
    );

    assert.deepEqual(ASSET_KINDS.handlers().map(({ kind }) => kind), [PIXEL_ART_KIND]);
    assert.deepEqual(ASSET_KINDS.descriptors.map(({ kind }) => kind), [PIXEL_ART_KIND]);
    const options = new SchemaParser(ASSET_KINDS.optionsSchema);
    assert.ok(options.parse({ defaultSize: kSize }).ok);
    for (const invalid of [{ defaultSize: { x: 0, y: 64 } }, { size: 64 }]) {
      assert.ok(options.parse(invalid).err, JSON.stringify(invalid));
    }
  });

  test("a created event loads the whole document; a deleted one clears all but its size", async() => {
    const handler = pixelArtAssetKind();
    const source = editedState();
    const state = handler.create("a");
    foldAssetEvent(handler, state, created(await handler.serialize(source)));
    assert.deepEqual(state.toJSON(), source.toJSON());
    assert.equal(state.toJSON().version, 1);

    foldAssetEvent(handler, state, event(ASSET_DELETED, { path: "a.pixelart", kind: PIXEL_ART_KIND }));
    const { buffer } = state.document;
    assert.deepEqual(buffer.size(), kSize);
    assert.deepEqual(buffer.pixels(), new Uint8ClampedArray(4 * 3 * 4));
    const cleared = serializePixelDocument(new PixelArtState(kSize).document);
    assert.deepEqual({ ...state.toJSON(), pixels: cleared.pixels }, cleared);
  });

  test("a malformed file throws before touching the document", () => {
    const handler = pixelArtAssetKind();
    const state = editedState();
    const before = state.toJSON();

    assert.throws(
      () => foldAssetEvent(handler, state, created(new TextEncoder().encode("{{"))),
      InvalidAssetFileError
    );
    assert.deepEqual(state.toJSON(), before);
  });

  test("folds commands, packed or stored with base64 pixels, and ignores any other event", () => {
    const handler = pixelArtAssetKind({ defaultSize: kSize });
    const state = handler.create("a");
    const before = state.toJSON();
    for (const ignored of [
      event(PIXEL_ART_COMMAND, { ...kStroke, seq: -1 }),
      event(PIXEL_ART_COMMAND, null),
      event("something.else", kStroke)
    ]) {
      foldAssetEvent(handler, state, ignored);
      assert.deepEqual(state.toJSON(), before);
    }

    for (const stored of [kStroke, packed(kStroke)]) {
      const folded = handler.create("a");
      foldAssetEvent(handler, folded, event(PIXEL_ART_COMMAND, stored));
      assert.deepEqual(folded.document.buffer.samplePixel(1, 1), kRedBytes);
    }
    const replaced = command("texture-replaced", { size: { x: 1, y: 1 }, pixels: new Uint8Array() });
    foldAssetEvent(handler, state, event(PIXEL_ART_COMMAND, {
      ...replaced,
      metadata: { ...replaced.metadata, pixels: "ChQe/w==" }
    }));
    assert.deepEqual(state.document.buffer.size(), { x: 1, y: 1 });
    assert.deepEqual(state.document.buffer.samplePixel(0, 0), [10, 20, 30, 255]);
  });

  test("previews as a PNG, and converts a .png no larger than 2048 pixels", async() => {
    const handler = pixelArtAssetKind();
    const convert = handler.conversions?.[".png"];
    assert.ok(convert && handler.preview);
    const source = editedState();
    const preview = await handler.preview(source);
    assert.ok(preview);
    assert.equal(preview.type, "image/png");
    const state = handler.create("a");
    handler.load(state, (await convert(preview.bytes)).content);
    assert.deepEqual(state.document.buffer.size(), kSize);
    assert.deepEqual(state.document.buffer.pixels(), source.document.buffer.pixels());

    for (const [x, refused] of [[2048, false], [2049, true]] as const) {
      const { data } = await encodePngPixels(new Uint8ClampedArray(x * 4), { x, y: 1 });
      const converted = Promise.resolve(convert(data));
      await (refused ? assert.rejects(converted, RangeError) : converted);
    }
  });

  test("summarizes a change by its new size, or by its count of changed pixels", () => {
    const { summarizeChange } = pixelArtAssetKind();
    const before = editedState();
    const after = editedState();
    assert.equal(summarizeChange?.(before, after), null);
    after.document.buffer.drawPixels([{ x: 1, y: 0 }], RED);
    assert.equal(summarizeChange?.(before, after), "1 pixel changed");
    after.document.buffer.drawPixels([{ x: 2, y: 2 }], { r: 255, g: 255, b: 255, a: 254 });
    assert.equal(summarizeChange?.(before, after), "2 pixels changed");
    after.document.buffer.resize({ x: 64, y: 32 });
    assert.equal(summarizeChange?.(before, after), "resized from 4×3 to 64×32");
  });

  test("a live room sends PNG snapshots and corrects a stale stroke, each room on its own", async() => {
    const handler = pixelArtAssetKind({ defaultSize: kSize });
    const [room, other] = [new LiveAssetRoom(handler), new LiveAssetRoom(handler)];
    const stale = { ...kStroke, clientId: "bob", basis: 0 };
    await room.receive("alice", command(
      "stroke",
      { color: BLUE, positions: [kPixel] },
      { clientId: "alice" }
    ));
    await room.connect("bob");
    const [snapshot] = room.take<PixelWireSnapshot>("bob");
    assert.ok(snapshot.type === "snapshot" && !(snapshot.data.pixels instanceof Uint8Array));
    assert.deepEqual(
      await decodePngPixels(snapshot.data.pixels, kSize),
      room.state.document.buffer.pixels()
    );

    await room.receive("bob", stale);
    const [correction] = room.take("bob");
    assert.ok(correction.type === "correction");
    assert.deepEqual(correction.data.metadata, { xy: [1, 1], rgba: [0, 0, 255, 255] });
    await other.receive("bob", stale);
    assert.deepEqual(other.state.document.buffer.samplePixel(1, 1), kRedBytes);
  });
});
