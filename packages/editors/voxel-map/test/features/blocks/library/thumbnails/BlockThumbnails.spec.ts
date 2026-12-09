// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockShapeRegistry,
  BlocksetAtlases,
  BlocksetList,
  type AtlasImage
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BlockThumbnails,
  type ThumbnailCodec,
  type ThumbnailStore
} from "../../../../../src/features/blocks/library/thumbnails/BlockThumbnails.ts";
import {
  ThumbnailKeys,
  type ThumbnailSubject
} from "../../../../../src/features/blocks/library/thumbnails/ThumbnailKeys.ts";
import { BlockRenderSources } from "../../../../../src/features/blocks/rendering/BlockRenderSources.ts";
import type { PixelBuffer } from "../../../../../src/features/blocks/rendering/AtlasPixels.ts";
import { createBlock } from "../../../../helpers/blockSources.ts";

class FakeStore implements ThumbnailStore {
  readonly images = new Map<string, Blob>();
  readonly reads: string[][] = [];

  async read(
    keys: readonly string[]
  ): Promise<Map<string, Blob>> {
    this.reads.push([...keys]);

    return new Map(
      keys.flatMap((key) => {
        const image = this.images.get(key);

        return image === undefined ? [] : [[key, image] as const];
      })
    );
  }

  async write(
    key: string,
    image: Blob
  ): Promise<void> {
    this.images.set(key, image);
  }
}

function fakeBitmap(
  width: number
): ImageBitmap {
  return {
    width,
    height: width,
    close: () => void 0
  } as ImageBitmap;
}

const kCodec: ThumbnailCodec = {
  encode: async(image) => new Blob([String(image.width)]),
  decode: async(image) => fakeBitmap(
    image instanceof Blob ? Number(await image.text()) : image.width
  )
};

function fakeImage(
  width: number
): ImageData {
  return {
    width,
    height: width,
    data: new Uint8ClampedArray(width * width * 4)
  } as ImageData;
}

function pixels(
  red: number
): PixelBuffer {
  return {
    width: 1,
    height: 1,
    data: new Uint8ClampedArray([red, 0, 0, 255])
  };
}

function setup() {
  const atlases = new BlocksetAtlases({
    blocksets: new BlocksetList([
      {
        id: "atlas",
        src: "atlas.png",
        tileSize: 1
      }
    ])
  });
  const texture = new THREE.Texture<AtlasImage>(document.createElement("canvas"));
  atlases.registerTexture("atlas", texture);
  const state = { pixels: pixels(255) };
  const sources = new BlockRenderSources({
    shapes: BlockShapeRegistry.createDefault(),
    atlases,
    readPixels: () => state.pixels
  });
  const store = new FakeStore();

  return {
    store,
    texture,
    state,
    thumbnails: new BlockThumbnails({
      sources,
      store,
      codec: kCodec
    }),
    keyOf: (subject: ThumbnailSubject) => new ThumbnailKeys(sources).compute(subject.block)
  };
}

function subject(
  id: number
) {
  return {
    block: createBlock({ id })
  };
}

async function until(
  condition: () => boolean
): Promise<void> {
  while (!condition()) {
    await setImmediate();
  }
}

async function rememberedAt64() {
  const context = setup();
  const { store, thumbnails } = context;
  const cell = subject(1);
  thumbnails.find(cell);
  await until(() => store.reads.length === 1);
  thumbnails.remember(cell, fakeImage(64));
  await until(() => thumbnails.find(cell) !== undefined && store.images.size === 1);

  return {
    ...context,
    cell
  };
}

describe("BlockThumbnails", () => {
  it("serves a stored thumbnail once its key resolves, then reports it loaded", async() => {
    const { store, thumbnails, keyOf } = setup();
    const cell = subject(1);
    store.images.set(await keyOf(cell) ?? "", new Blob(["96"]));
    let loaded = 0;
    thumbnails.subscribe("loaded", () => loaded++);

    assert.equal(thumbnails.find(cell), undefined);
    await until(() => loaded === 1);

    assert.equal(thumbnails.find(cell)?.width, 96);
  });

  it("looks every preloaded key up in the store", async() => {
    const { store, thumbnails, keyOf } = setup();
    const cells = [subject(1), subject(2), subject(3)];

    thumbnails.preload(cells);
    await until(() => store.reads.flat().length === 3);

    const keys = await Promise.all(cells.map(keyOf));
    assert.deepEqual(store.reads.flat().sort(), keys.sort());
  });

  it("keeps a remembered capture in memory and in the store", async() => {
    const { store, thumbnails, keyOf, cell } = await rememberedAt64();

    assert.equal(thumbnails.find(cell)?.width, 64);
    assert.equal(await store.images.get(await keyOf(cell) ?? "")?.text(), "64");
  });

  it("looks a thumbnail up again once the atlas pixels change", async() => {
    const { store, texture, state, thumbnails, cell } = await rememberedAt64();

    state.pixels = pixels(0);
    texture.needsUpdate = true;

    assert.equal(thumbnails.find(cell), undefined);
    await until(() => store.reads.length === 2);
    assert.equal(thumbnails.find(cell), undefined);
  });

  it("serves the same thumbnail when the atlas changes back", async() => {
    const { store, texture, state, thumbnails, cell } = await rememberedAt64();
    let loaded = 0;
    thumbnails.subscribe("loaded", () => loaded++);

    state.pixels = pixels(0);
    texture.needsUpdate = true;
    thumbnails.find(cell);
    await until(() => store.reads.length === 2);
    state.pixels = pixels(255);
    texture.needsUpdate = true;
    thumbnails.find(cell);
    await until(() => loaded === 1);

    assert.equal(thumbnails.find(cell)?.width, 64);
  });

  it("remembers nothing before the subject's key resolves", async() => {
    const { store, thumbnails } = setup();

    thumbnails.remember(subject(1), fakeImage(64));
    await until(() => store.reads.length === 1);

    assert.equal(store.images.size, 0);
  });
});
