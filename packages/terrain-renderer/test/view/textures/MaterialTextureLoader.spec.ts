// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";

// Import Internal Dependencies
import {
  MaterialTextureLoader,
  type DecodedMaterialImage,
  type MaterialImageSource
} from "#src/view/textures/MaterialTextureLoader.ts";
import type { MaterialMap } from "#src/model/TerrainMaterials.ts";
import type { MaterialImage } from "#src/view/textures/MaterialTextureStore.ts";

interface LabelledImage extends DecodedMaterialImage {
  readonly label: string;
}

class RecordingTarget {
  writes: string[] = [];
  materialTextureSize = 1024;

  writeMaterialMap(
    slot: number,
    map: MaterialMap,
    image: MaterialImage | null
  ): void {
    const label = image === null ? "none" : `${(image as LabelledImage).label}@${image.width}`;
    this.writes.push(`${map} ${slot} ${label}`);
  }
}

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
  const view = new RecordingTarget();
  const failed: Array<string | null> = [];
  let gate: Promise<void> = Promise.resolve();

  async function decode(
    bytes: Uint8Array,
    size: number
  ): Promise<LabelledImage> {
    await gate;
    const label = new TextDecoder().decode(bytes);
    if (label === "broken") {
      throw new Error("unsupported format");
    }

    return { label, width: size, height: size, close: () => undefined };
  }

  const loader = new MaterialTextureLoader<Source>({
    view,
    decode,
    failed: (source) => failed.push(source.label)
  });

  return {
    view,
    loader,
    failed,
    holdDecodes(): () => void {
      const { promise, resolve } = Promise.withResolvers<void>();
      gate = promise;

      return resolve;
    }
  };
}

describe("MaterialTextureLoader", () => {
  test("an assigned map is decoded at the texture size, an empty map is not written", async() => {
    const { view, loader } = loaderSetup();
    loader.assign(0, "albedo", new Source("grass"));
    loader.assign(0, "normal", null);
    await settle();

    assert.deepEqual(view.writes, ["albedo 0 grass@1024"]);
  });

  test("assigning the same source again writes nothing, a source with no bytes clears the map", async() => {
    const { view, loader } = loaderSetup();
    const grass = new Source("grass");
    loader.assign(0, "albedo", grass);
    await settle();
    loader.assign(0, "albedo", grass);
    loader.assign(0, "height", new Source(null));
    await settle();

    assert.deepEqual(view.writes, ["albedo 0 grass@1024", "height 0 none"]);
  });

  test("a texture size change resizes the view and rewrites every known map", async() => {
    const { view, loader } = loaderSetup();
    loader.assign(0, "albedo", new Source("grass"));
    loader.assign(0, "normal", null);
    await settle();
    view.writes.length = 0;

    loader.textureSize = 512;
    await settle();

    assert.equal(view.materialTextureSize, 512);
    assert.deepEqual(view.writes.sort(), ["albedo 0 grass@512", "normal 0 none"]);
  });

  test("reload rewrites a map with its source's new bytes", async() => {
    const { view, loader } = loaderSetup();
    const grass = new Source("grass");
    loader.assign(0, "albedo", grass);
    await settle();

    grass.label = "grass-v2";
    loader.reload(0, "albedo");
    await settle();

    assert.deepEqual(view.writes, ["albedo 0 grass@1024", "albedo 0 grass-v2@1024"]);
  });

  test("a decode that ends after its map was reassigned or its slot forgotten is dropped", async() => {
    const { view, loader, holdDecodes } = loaderSetup();
    const open = holdDecodes();
    loader.assign(0, "albedo", new Source("grass"));
    loader.assign(0, "albedo", new Source("sand"));
    loader.assign(1, "albedo", new Source("rock"));
    loader.forget(1);
    open();
    await settle();

    assert.deepEqual(view.writes, ["albedo 0 sand@1024"]);
  });

  test("a source that cannot be decoded falls back and is reported", async() => {
    const { view, loader, failed } = loaderSetup();
    loader.assign(2, "orm", new Source("broken"));
    await settle();

    assert.deepEqual(view.writes, ["orm 2 none"]);
    assert.deepEqual(failed, ["broken"]);
  });

  test("nothing is written once disposed", async() => {
    const { view, loader } = loaderSetup();
    loader.assign(0, "albedo", new Source("grass"));
    loader.dispose();
    await settle();

    assert.deepEqual(view.writes, []);
  });
});
