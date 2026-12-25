// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  BlockThumbnails,
  type ThumbnailCodec
} from "../../../../../src/features/blocks/library/thumbnails/BlockThumbnails.ts";
import { ThumbnailKeys } from "../../../../../src/features/blocks/library/thumbnails/ThumbnailKeys.ts";
import {
  AtlasFixture,
  createBlock
} from "../../../../helpers/blockSources.ts";
import {
  FakeStore,
  until
} from "../../../../helpers/thumbnails.ts";

// CONSTANTS
const kCodec: ThumbnailCodec = {
  encode: async(image) => new Blob([String(image.width)]),
  decode: async(image) => {
    return {
      width: image instanceof Blob ? Number(await image.text()) : image.width,
      height: 1,
      close: () => void 0
    };
  }
};
const kCapture = {
  width: 64,
  height: 64
} as ImageData;

function setup() {
  const atlas = new AtlasFixture();
  const store = new FakeStore();
  const thumbnails = new BlockThumbnails({
    sources: atlas.sources,
    store,
    codec: kCodec
  });
  const state = { loaded: 0 };
  thumbnails.subscribe("loaded", () => state.loaded++);
  const cells = [1, 2, 3].map((id) => {
    return { block: createBlock({ id }) };
  });

  return {
    atlas,
    store,
    thumbnails,
    state,
    cells,
    keys: () => Promise.all(cells.map(
      async({ block }) => await new ThumbnailKeys(atlas.sources).compute(block) ?? ""
    ))
  };
}

describe("BlockThumbnails", () => {
  it("serves a stored thumbnail once its key resolves, then reports it loaded", async() => {
    const { store, thumbnails, state, cells: [cell], keys } = setup();
    store.images.set((await keys())[0], new Blob(["96"]));

    assert.equal(thumbnails.find(cell), undefined);
    await until(() => state.loaded === 1);

    assert.equal(thumbnails.find(cell)?.width, 96);
  });

  it("looks every preloaded key up in the store", async() => {
    const { store, thumbnails, cells, keys } = setup();

    thumbnails.preload(cells);
    await until(() => store.reads.flat().length === 3);

    assert.deepEqual(store.reads.flat().sort(), (await keys()).sort());
  });

  it("remembers a capture in memory and in the store, for the atlas pixels it shows", async() => {
    const { atlas, store, thumbnails, state, cells: [cell], keys } = setup();
    const [key] = await keys();
    thumbnails.find(cell);
    await until(() => store.reads.length === 1);
    thumbnails.remember(cell, kCapture);
    await until(() => thumbnails.find(cell) !== undefined && store.images.size === 1);
    assert.equal(thumbnails.find(cell)?.width, 64);
    assert.equal(await store.images.get(key)?.text(), "64");

    atlas.repaint(() => 7);
    assert.equal(thumbnails.find(cell), undefined);
    await until(() => store.reads.length === 2);
    assert.equal(thumbnails.find(cell), undefined);

    const { loaded } = state;
    atlas.repaint((x) => (x < 2 ? 255 : 0));
    thumbnails.find(cell);
    await until(() => state.loaded === loaded + 1);
    assert.equal(thumbnails.find(cell)?.width, 64);
  });

  it("remembers nothing before the key resolves", async() => {
    const { store, thumbnails, cells: [cell] } = setup();

    thumbnails.remember(cell, kCapture);
    await until(() => store.reads.length === 1);

    assert.equal(store.images.size, 0);
  });
});
