// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CATALOG_REPLACE } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { ModelFileError } from "#src/file/errors/ModelFileError.ts";
import { modelFile } from "../helpers/modelFiles.ts";

// CONSTANTS
const kBytes = new Uint8Array([1, 2]);

describe("ModelFile", () => {
  test("replaces the model with a file of its format, whatever its case", async() => {
    const { catalog, file } = modelFile("models/hero.fbx");
    const upload = new File([kBytes], "Hero.FBX");

    assert.equal(await file.replace(upload), true);
    catalog.replaced = false;
    assert.equal(await file.replace(upload), false);
    await assert.rejects(
      file.replace(new File([kBytes], "hero.glb")),
      new ModelFileError("\"hero.glb\" is not a .fbx file.")
    );
    assert.deepEqual(catalog.replacements, [["model-1", kBytes], ["model-1", kBytes]]);
  });

  test("downloads the stored bytes named after the asset, and nothing while empty", async() => {
    const { document, file } = modelFile("models/hero.glb");
    assert.deepEqual([file.download(), file.byteLength], [null, 0]);

    document.load(kBytes);
    const download = file.download();
    assert.equal(file.byteLength, 2);
    assert.equal(download?.name, "hero.glb");
    assert.equal(download.blob.type, "model/gltf-binary");
    assert.deepEqual(new Uint8Array(await download.blob.arrayBuffer()), kBytes);
  });

  test("reports changed rights until unsubscribed", () => {
    const { catalog, file } = modelFile("hero.glb");
    const seen: boolean[] = [];
    const unsubscribe = file.subscribeRights(() => seen.push(file.replaceable));

    catalog.emit("rights");
    catalog.rights.add(CATALOG_REPLACE);
    catalog.emit("rights");
    unsubscribe();
    catalog.emit("rights");
    assert.deepEqual(seen, [false, true]);
  });
});
