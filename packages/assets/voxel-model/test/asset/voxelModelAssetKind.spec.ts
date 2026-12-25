// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetKindRegistry,
  InvalidAssetFileError
} from "@jolly-pixel/asset-server";
import { SchemaParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import { linkedTextureId } from "#src/asset/linkedTexture.ts";
import {
  createVoxelModelFile,
  VOXEL_MODEL_EXTENSION,
  VOXEL_MODEL_KIND
} from "#src/asset/voxelModel.ts";
import {
  ASSET_KINDS,
  voxelModelAssetKind
} from "#src/asset/voxelModelAssetKind.ts";
import { VOXEL_MODEL_FILE } from "#src/asset/voxelModelFile.ts";
import type { VoxelModelCommand } from "#src/model/types.ts";
import {
  EMPTY_MODEL,
  folderNode,
  REFERENCE_IMAGE,
  TEXTURE,
  WALK
} from "../helpers/commands.ts";

// CONSTANTS
const kSkin = { ...REFERENCE_IMAGE, kind: "pixelart" };

function loadedKind(
  ...commands: VoxelModelCommand[]
) {
  const handler = voxelModelAssetKind();
  const state = handler.create("model");
  const file = createVoxelModelFile({ texture: TEXTURE });
  state.load(file);
  for (const command of commands) {
    state.applyCommand(command);
  }

  return { handler, state, file };
}

describe("ASSET_KINDS", () => {
  test("describes the one kind it handles, which takes no options", () => {
    const parser = new SchemaParser(ASSET_KINDS.optionsSchema);

    for (const kinds of [ASSET_KINDS.handlers(), ASSET_KINDS.descriptors]) {
      assert.deepEqual(kinds.map(({ kind }) => kind), [VOXEL_MODEL_KIND]);
    }
    assert.ok(parser.parse({}).ok);
    for (const options of [{ snapshot: { delay: 10 } }, { chunkSize: 8 }]) {
      assert.ok(parser.parse(options).err, JSON.stringify(options));
    }
  });

  test("claims .voxelmodel.json paths but leaves plain JSON to the fallback", () => {
    const registry = new AssetKindRegistry(ASSET_KINDS.handlers());

    assert.equal(registry.resolve("models/hero.voxelmodel.json").kind, VOXEL_MODEL_KIND);
    assert.equal(registry.resolve("models/hero.json").kind, "binary");
    assert.deepEqual(Object.keys(registry.contentTypes()), [VOXEL_MODEL_EXTENSION]);
  });
});

describe("voxelModelAssetKind", () => {
  test("depends on its texture, animation sets and reference image, which follow a copy", () => {
    const { handler, state } = loadedKind(
      { action: "animation-set-linked", link: WALK },
      { action: "reference-image-changed", image: kSkin }
    );
    const dependencies = [
      TEXTURE,
      { id: "walk", kind: "voxelanimation" },
      { id: "concept", kind: "pixelart" }
    ];
    assert.deepEqual(handler.dependencies?.(state), dependencies);
    assert.equal(
      linkedTextureId({ listDependencies: () => [dependencies[1], TEXTURE] }, "model"),
      TEXTURE.id
    );

    handler.rebind?.(state, new Map([TEXTURE.id, "walk"].map((id) => [id, `${id}-copy`])));
    assert.deepEqual(
      state.dependencies().map(({ id }) => id),
      ["texture-1-copy", "walk-copy", "concept"]
    );
    handler.rebind?.(state, new Map([["concept", "concept-copy"]]));
    assert.deepEqual(state.toJSON().referenceImage, { ...kSkin, id: "concept-copy" });
    assert.deepEqual(state.snapshot().animationSets, [{ ...WALK, id: "walk-copy" }]);
  });

  test("lists a reference image that is the model's texture too only once", () => {
    const { state } = loadedKind({
      action: "reference-image-changed",
      image: { ...REFERENCE_IMAGE, ...TEXTURE }
    });

    assert.deepEqual(state.dependencies(), [TEXTURE]);
  });

  test("holds nothing before a load and after a clear, and refuses to serialize then", () => {
    const { handler, state } = loadedKind({ action: "reference-image-changed", image: kSkin });
    assert.deepEqual(state.texture, TEXTURE);

    handler.clear(state);

    for (const empty of [state, handler.create("model")]) {
      assert.equal(empty.texture, null);
      assert.deepEqual(empty.dependencies(), []);
      assert.deepEqual(empty.snapshot(), EMPTY_MODEL);
      assert.throws(() => empty.toJSON(), InvalidAssetFileError);
    }
    assert.throws(
      () => linkedTextureId({ listDependencies: () => state.dependencies() }, "hero"),
      /"hero" has no pixel-art texture/
    );
  });

  test("reports a file whose tree is broken as an invalid file", () => {
    const { handler, state, file } = loadedKind();

    assert.throws(
      () => handler.load(state, VOXEL_MODEL_FILE.encode({ ...file, nodes: [folderNode("a", "ghost")] })),
      InvalidAssetFileError
    );
  });

  test("builds the model with every field its stored form omits, but no reference image", async() => {
    const { handler, state, file } = loadedKind(
      { action: "animation-set-linked", link: WALK },
      { action: "reference-image-changed", image: REFERENCE_IMAGE }
    );
    const stored = await handler.serialize(state);
    const reloaded = handler.create("model");
    handler.load(reloaded, stored);
    assert.deepEqual(reloaded.toJSON(), state.toJSON());

    assert.ok(handler.build?.dependencies);
    const built = JSON.parse(new TextDecoder().decode(await handler.build.build(state, stored)));

    assert.deepEqual(built, { ...file, animationSets: [WALK] });
    assert.deepEqual(
      handler.build.dependencies(state),
      [TEXTURE, { id: "walk", kind: "voxelanimation" }]
    );
  });
});
