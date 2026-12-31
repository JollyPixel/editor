// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";

// Import Internal Dependencies
import {
  MATERIAL_MAPS,
  MATERIAL_SLOT_COUNT,
  MaterialTextureLoader,
  type MaterialImage,
  type MaterialImageSource,
  type TextureCopier
} from "#src/index.ts";
import {
  MATERIAL_TECHNIQUE_BITS,
  MaterialTextureStore,
  type MaterialArrays
} from "#src/view/textures/MaterialTextureStore.ts";

class Source implements MaterialImageSource {
  label: string | null;

  constructor(
    label: string | null
  ) {
    this.label = label;
  }

  async read(): Promise<Uint8Array | null> {
    return this.label === null ? null : new TextEncoder().encode(this.label);
  }
}

function loaderSetup() {
  const writes: string[] = [];
  const closed: string[] = [];
  const failed: (string | null)[] = [];
  const labels = new Map<MaterialImage, string>();
  const view = {
    materialTextureSize: 1024,
    writeMaterialMap(
      slot: number,
      map: string,
      image: MaterialImage | null
    ) {
      writes.push(`${map} ${slot} ${image ? `${labels.get(image)}@${image.width}` : "none"}`);
    }
  };
  const loader = new MaterialTextureLoader<Source>({
    view,
    failed: (source) => failed.push(source.label),
    async decode(bytes, size) {
      const label = new TextDecoder().decode(bytes);
      if (label === "broken") {
        throw new Error("unsupported format");
      }
      const image = { width: size, height: size, close: () => closed.push(label) };
      labels.set(image, label);

      return image;
    }
  });

  return {
    loader,
    closed,
    failed,
    async written(): Promise<string[]> {
      await settle();

      return writes.splice(0).sort();
    }
  };
}

function storeSetup(
  ...slots: number[]
) {
  const copies: Parameters<TextureCopier["copyTextureToTexture"]>[] = [];
  const replaced: MaterialArrays[] = [];
  const store = new MaterialTextureStore({
    copier: { copyTextureToTexture: (...copy) => copies.push(copy) },
    replaced: (arrays) => replaced.push(arrays)
  });
  for (const slot of slots) {
    store.materialChanged(slot, { tiling: 4 });
  }

  return { store, copies, replaced };
}

function image(
  size: number
): MaterialImage {
  return { width: size, height: size };
}

describe("MaterialTextureLoader", () => {
  test("decodes each map its source gives at the texture size, and clears one without bytes", async() => {
    const { loader, closed, written } = loaderSetup();
    const grass = new Source("grass");
    loader.assign(0, "albedo", grass);
    loader.assign(0, "normal", null);
    loader.assign(0, "height", new Source(null));
    assert.deepEqual(await written(), ["albedo 0 grass@1024", "height 0 none"]);
    assert.deepEqual([closed, loader.decoding], [["grass"], false]);

    loader.assign(0, "albedo", grass);
    loader.textureSize = 1024;
    loader.reload(5, "albedo");
    assert.deepEqual(await written(), [], "nothing changed");

    grass.label = "grass-v2";
    loader.reload(0, "albedo");
    assert.deepEqual(await written(), ["albedo 0 grass-v2@1024"]);

    loader.textureSize = 512;
    assert.equal(loader.textureSize, 512);
    assert.deepEqual(await written(), ["albedo 0 grass-v2@512", "height 0 none", "normal 0 none"]);
  });

  test("drops a decode that ends after a reassignment, a forgotten slot or a disposal", async() => {
    const { loader, written } = loaderSetup();
    loader.assign(0, "albedo", new Source("grass"));
    loader.assign(0, "albedo", new Source("sand"));
    loader.assign(1, "albedo", new Source("rock"));
    loader.forget(1);
    assert.deepEqual(await written(), ["albedo 0 sand@1024"]);

    loader.assign(0, "albedo", new Source("grass"));
    loader.dispose();
    assert.deepEqual(await written(), []);
  });

  test("a source that cannot be decoded falls back and is reported", async() => {
    const { loader, failed, written } = loaderSetup();
    loader.assign(2, "orm", new Source("broken"));

    assert.deepEqual(await written(), ["orm 2 none"]);
    assert.deepEqual([failed, loader.decoding], [["broken"], false]);
  });
});

describe("MaterialTextureStore", () => {
  test("a material takes the lowest free array layer, whatever its slot, and frees it on removal", () => {
    const { store } = storeSetup(200, 3);
    store.materialRemoved(200);
    store.materialChanged(7, { tiling: 8, heightBlend: true });
    const data = Array.from(store.slots.image.data as Float32Array);

    assert.deepEqual([store.index(3), store.index(7), store.index(200)], [1, 0, undefined]);
    assert.deepEqual(data.slice(7 * 4, 8 * 4), [1, 8, 0, MATERIAL_TECHNIQUE_BITS.heightBlend]);
    assert.deepEqual(data.slice(200 * 4, 201 * 4), [0, 0, 0, 0]);
  });

  test("an image is copied into its material's array layer, and a null image falls back", () => {
    const { store, copies } = storeSetup(0, 5);
    const albedo = image(store.size);
    store.writeMap(5, "albedo", albedo);
    store.writeMap(5, "height", image(store.size));
    store.writeMap(5, "orm", image(store.size));
    store.writeMap(5, "orm", null);

    assert.deepEqual(copies.map(([, destination, , position]) => [destination, position?.z]), [
      [store.arrays.albedo, 1],
      [store.arrays.height, 1],
      [store.arrays.orm, 1]
    ]);
    assert.equal(copies[0][0].image, albedo);
    assert.deepEqual(MATERIAL_MAPS.filter((map) => store.hasMap(5, map)).sort(), ["albedo", "height"]);
    assert.equal(store.hasMap(0, "albedo"), false);
  });

  test("an image of another size, for an empty slot, or a slot off the table is refused", () => {
    const { store } = storeSetup(0);

    assert.throws(() => store.writeMap(0, "albedo", image(store.size / 2)), RangeError);
    assert.throws(() => store.writeMap(1, "albedo", image(store.size)), RangeError);
    assert.throws(() => store.materialChanged(MATERIAL_SLOT_COUNT, { tiling: 4 }), RangeError);
  });

  test("past its capacity, the store moves every material into larger arrays", () => {
    const { store, copies, replaced } = storeSetup(0, 1, 2, 3);
    const { arrays: previous, capacity } = store;
    store.materialChanged(4, { tiling: 4 });

    assert.deepEqual([capacity, store.capacity, store.index(4)], [4, 8, 4]);
    assert.deepEqual(replaced, [store.arrays]);
    assert.deepEqual(
      copies.map(([source, destination, region]) => [source, destination, region?.min.z, region?.max.z]),
      MATERIAL_MAPS.map((map) => [previous[map], store.arrays[map], 0, capacity])
    );
  });

  test("a new texture size replaces the arrays empty, so every map must be written again", () => {
    const { store, copies, replaced } = storeSetup(0);
    store.writeMap(0, "albedo", image(store.size));
    copies.length = 0;
    store.resize(store.size);
    assert.deepEqual(replaced, [], "the same size keeps them");
    store.resize(512);

    assert.equal(store.arrays.albedo.image.width, 512);
    assert.deepEqual([replaced, copies], [[store.arrays], []]);
    assert.deepEqual([store.hasMap(0, "albedo"), store.index(0)], [false, 0]);
  });
});
