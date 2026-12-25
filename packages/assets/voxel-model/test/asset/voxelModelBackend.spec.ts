// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  FoldedAsset,
  openAssetProject,
  type OpenedAssetProject
} from "@jolly-pixel/asset-server/testing";
import {
  PIXEL_ART_KIND,
  pixelArtAssetKind
} from "@jolly-pixel/asset.pixel-art";

// Import Internal Dependencies
import {
  createVoxelModelFile,
  VOXEL_MODEL_COMMAND,
  VOXEL_MODEL_FILE,
  VOXEL_MODEL_KIND,
  voxelModelAssetKind
} from "#src/index.ts";
import {
  blockAdded,
  blockNode,
  EMPTY_MODEL,
  folderAdded,
  networkCommand,
  TEXTURE
} from "../helpers/commands.ts";
import { csModelBytes } from "../helpers/csModel.ts";

// CONSTANTS
const kPath = "models/hero.voxelmodel.json";

function openProject(
  files?: Record<string, Uint8Array>
) {
  return openAssetProject({
    handlers: [voxelModelAssetKind(), pixelArtAssetKind()],
    files,
    snapshot: { delay: 0 }
  });
}

async function storedModel(
  { source }: OpenedAssetProject
) {
  return VOXEL_MODEL_FILE.decode(await source.read(kPath));
}

describe("voxel-model asset kind over a real back-end", () => {
  test("a model created empty or from a .csmodel comes with a same-named texture", async() => {
    const csModel = csModelBytes({ nodes: [{ id: 1, name: "Lid" }] });
    for (const [content, blockName] of [[null, "Block"], [csModel, "Lid"]] as const) {
      await using project = await openProject();
      const { catalog, kinds, writer } = project.backend;

      const model = (await writer.create({
        path: kPath,
        actor: { type: "user", id: "alice" },
        ...content === null ?
          { kind: VOXEL_MODEL_KIND } :
          { converted: (await kinds.convert(VOXEL_MODEL_KIND, ".csmodel", content)).unwrap() }
      })).unwrap();
      await project.backend.flush();

      const texture = catalog.snapshot().assets.find(({ path }) => path === "models/hero.pixelart");
      assert.equal(texture?.kind, PIXEL_ART_KIND);
      const reference = { id: texture.id, kind: PIXEL_ART_KIND };
      assert.deepEqual(catalog.dependencies.listDependencies(model.assetId), [reference]);

      const file = await storedModel(project);
      assert.deepEqual(file.texture, reference);
      assert.deepEqual(file.nodes.map(({ kind, name }) => [kind, name]), [["block", blockName]]);
    }
  });

  test("one room carries the commands its tree accepts to the file", async() => {
    await using project = await openProject({
      [kPath]: VOXEL_MODEL_FILE.encode(createVoxelModelFile({ texture: TEXTURE, blocks: [] }))
    });
    const { backend } = project;
    const [record] = backend.catalog.snapshot().assets;
    assert.equal(record.kind, VOXEL_MODEL_KIND);
    assert.deepEqual(backend.catalog.dependencies.listDependencies(record.id), [TEXTURE]);

    const client = await project.join("A", record.id);
    for (const command of [
      folderAdded("f"),
      blockAdded("a", "f"),
      { action: "node-renamed", id: "missing", name: "x" } as const,
      blockAdded("b", "missing")
    ]) {
      await client.send(networkCommand(command));
    }
    await backend.flush(record.id);

    assert.equal((await project.events(record.id, VOXEL_MODEL_COMMAND)).length, 2);
    const stored = await storedModel(project);
    assert.deepEqual(stored.nodes.map(({ id, parentId }) => [id, parentId]), [["f", null], ["a", "f"]]);
    assert.deepEqual(stored.texture, TEXTURE);
    const joined = (client.received as { payload?: { type?: string; data?: unknown; }; }[])
      .find(({ payload }) => payload?.type === "snapshot");
    assert.deepEqual(joined?.payload?.data, EMPTY_MODEL);
  });

  test("replays blocks stored before they carried their shape and flip, and keeps those that do", () => {
    const asset = new FoldedAsset(voxelModelAssetKind());
    const { flipAxes: _flipAxes, shape: _shape, ...legacy } = blockNode("old");
    const mirrored = blockNode("plane", null, {
      shape: { type: "plane" },
      flipAxes: { x: true, y: false, z: false }
    });

    for (const node of [legacy, mirrored]) {
      asset.command({ ...networkCommand(folderAdded("replaced")), node });
    }

    assert.deepEqual(asset.state.snapshot().nodes, [blockNode("old"), mirrored]);
  });
});
