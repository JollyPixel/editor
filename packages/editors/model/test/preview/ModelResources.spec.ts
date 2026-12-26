// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ModelResources } from "#src/preview/ModelResources.ts";
import { FakeModelCatalog } from "../helpers/modelFiles.ts";

// CONSTANTS
const kBlank = /^data:image\/png;base64,iVBOR/;

function modelResources(
  t: { after(cleanup: () => void): void; }
) {
  const catalog = new FakeModelCatalog();
  const onStale = mock.fn();
  const resources = new ModelResources(catalog, "models/hero.fbx", onStale);
  t.after(() => resources.dispose());

  return {
    catalog,
    onStale,
    resources,
    resolve: (url: string) => resources.manager.resolveURL(url)
  };
}

describe("ModelResources", () => {
  test("replaces files outside the model with a blank image and names them once", (t) => {
    const { resources, resolve } = modelResources(t);

    for (const url of [
      "textures/Skin%20Base.png",
      "C:\\art\\eyes.tga",
      "textures/50%.png",
      "textures/Skin%20Base.png"
    ]) {
      assert.match(resolve(url), kBlank, url);
    }
    for (const embedded of ["blob:abc", "data:image/png;base64,AA"]) {
      assert.equal(resolve(embedded), embedded);
    }
    assert.deepEqual(resources.names, ["Skin Base.png", "eyes.tga", "50%.png"]);
  });

  test("serves an asset beside the model once its content is fetched", async(t) => {
    const { catalog, resources, resolve } = modelResources(t);
    catalog.add("models/textures/skin.png", new Uint8Array([7]));
    assert.equal(await resources.fetched(), false);

    assert.match(resolve("textures\\skin.png"), kBlank);
    assert.equal(await resources.fetched(), true);
    const url = resolve("textures\\skin.png");
    const content = await fetch(url);
    assert.deepEqual(new Uint8Array(await content.arrayBuffer()), new Uint8Array([7]));
    assert.deepEqual(resources.names, []);

    resources.dispose();
    await assert.rejects(fetch(url));
  });

  test("names an asset beside the model whose content cannot be fetched", async(t) => {
    const { catalog, resources, resolve } = modelResources(t);
    catalog.add("models/skin.png");

    resolve("skin.png");
    await resources.fetched();
    assert.match(resolve("skin.png"), kBlank);
    assert.deepEqual(resources.names, ["skin.png"]);
  });

  test("turns stale when an asset lands at a path it resolved, not elsewhere", (t) => {
    const { catalog, onStale, resources, resolve } = modelResources(t);
    resolve("textures/skin.png");

    catalog.add("models/skin.png");
    assert.equal(onStale.mock.callCount(), 0);

    catalog.add("models/textures/skin.png");
    assert.equal(onStale.mock.callCount(), 1);

    resources.dispose();
    catalog.add("models/textures/skin.png");
    assert.equal(onStale.mock.callCount(), 1);
  });
});
