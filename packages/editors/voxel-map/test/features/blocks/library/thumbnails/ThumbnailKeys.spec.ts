// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockShapeRegistry,
  BlocksetAtlases,
  BlocksetList,
  MaterialGroupList,
  type AtlasImage
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { ThumbnailKeys } from "../../../../../src/features/blocks/library/thumbnails/ThumbnailKeys.ts";
import { BlockRenderSources } from "../../../../../src/features/blocks/rendering/BlockRenderSources.ts";
import type { PixelBuffer } from "../../../../../src/features/blocks/rendering/AtlasPixels.ts";
import { createBlock } from "../../../../helpers/blockSources.ts";

function setup() {
  const atlases = new BlocksetAtlases({
    blocksets: new BlocksetList([
      {
        id: "atlas",
        src: "atlas.png",
        tileSize: 2
      }
    ])
  });
  const texture = new THREE.Texture<AtlasImage>(document.createElement("canvas"));
  atlases.registerTexture("atlas", texture);
  const materialGroups = new MaterialGroupList();
  const state: { pixels: PixelBuffer | null; } = {
    pixels: {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255])
    }
  };
  const sources = new BlockRenderSources({
    shapes: BlockShapeRegistry.createDefault(),
    atlases,
    materialGroups,
    readPixels: () => state.pixels
  });

  return {
    keys: new ThumbnailKeys(sources),
    texture,
    materialGroups,
    state
  };
}

function nextKey(
  keys: ThumbnailKeys
): Promise<string> {
  return new Promise((resolve) => {
    keys.once("resolved", resolve);
  });
}

function repaint(
  texture: THREE.Texture,
  state: { pixels: PixelBuffer | null; }
): void {
  state.pixels = {
    width: 2,
    height: 1,
    data: new Uint8ClampedArray([0, 0, 255, 255, 0, 255, 0, 255])
  };
  texture.needsUpdate = true;
}

describe("ThumbnailKeys.compute", () => {
  it("gives the same key to the same block, atlas and group", async() => {
    const first = setup();
    const second = setup();
    const block = createBlock({});

    const key = await first.keys.compute(block);

    assert.match(key ?? "", /^[0-9a-f]{64}$/);
    assert.equal(await second.keys.compute(block), key);
  });

  it("changes the key once the atlas pixels change", async() => {
    const { keys, texture, state } = setup();
    const block = createBlock({});
    const before = await keys.compute(block);

    repaint(texture, state);

    assert.notEqual(await keys.compute(block), before);
  });

  it("changes the key once the block's material group changes", async() => {
    const { keys, materialGroups } = setup();
    const block = createBlock({ materialGroup: "gold" });
    materialGroups.define({
      id: "gold",
      metalness: 1
    });
    const before = await keys.compute(block);

    materialGroups.define({
      id: "gold",
      metalness: 0.5
    });

    assert.notEqual(await keys.compute(block), before);
  });

  it("has no key when the atlas pixels cannot be read", async() => {
    const { keys, state } = setup();
    state.pixels = null;

    assert.equal(await keys.compute(createBlock({})), null);
  });

  it("has no key when the block's blockset has no atlas", async() => {
    const { keys } = setup();
    const block = createBlock({
      defaultTexture: {
        blocksetId: "missing",
        col: 0,
        row: 0
      }
    });

    assert.equal(await keys.compute(block), null);
  });
});

describe("ThumbnailKeys.peek", () => {
  it("has no key until it resolves, then reports and keeps it", async() => {
    const { keys } = setup();
    const subject = { block: createBlock({}) };

    assert.equal(keys.peek(subject), undefined);
    const key = await nextKey(keys);

    assert.equal(key, await keys.compute(subject.block));
    assert.equal(keys.peek(subject), key);
  });

  it("resolves again once the atlas changes", async() => {
    const { keys, texture, state } = setup();
    const subject = { block: createBlock({}) };
    keys.peek(subject);
    const before = await nextKey(keys);

    repaint(texture, state);

    assert.equal(keys.peek(subject), undefined);
    const after = await nextKey(keys);
    assert.notEqual(after, before);
    assert.equal(keys.peek(subject), after);
  });

  it("resolves each rebuilt subject on its own", async() => {
    const { keys } = setup();
    const block = createBlock({});
    keys.peek({ block });
    await nextKey(keys);

    assert.equal(keys.peek({ block }), undefined);
  });
});
