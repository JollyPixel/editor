// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";
import {
  createAssetBackend,
  foldAssetEvent
} from "@jolly-pixel/asset-server";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import {
  PIXEL_ART_KIND,
  pixelArtAssetKind
} from "@jolly-pixel/asset.pixel-art";
import * as EventStore from "@jolly-pixel/event-store";
import {
  decodeFrame,
  Server
} from "@jolly-pixel/network";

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
const kActor: EventStore.Actor = {
  type: "user",
  id: "alice"
};

async function openProject(
  files: Record<string, Uint8Array> = {}
) {
  const source = new MemoryAssetSource();
  for (const [path, content] of Object.entries(files)) {
    await source.write(path, content);
  }
  const eventStore = EventStore.persistence.memory();
  const backend = await createAssetBackend({
    source,
    eventStore,
    handlers: [voxelModelAssetKind(), pixelArtAssetKind()],
    snapshot: { delay: 0 },
    reconcile: { watch: false }
  });

  return {
    backend,
    eventStore,
    storedModel: async() => VOXEL_MODEL_FILE.decode(await source.read(kPath)),
    async [Symbol.asyncDispose]() {
      await backend[Symbol.asyncDispose]();
      await eventStore[Symbol.asyncDispose]();
    }
  };
}

describe("voxel-model asset kind over a real back-end", () => {
  test("a model created empty or from a .csmodel comes with a same-named texture", async() => {
    const csModel = csModelBytes({ nodes: [{ id: 1, name: "Lid" }] });
    for (const [content, blockName] of [[null, "Block"], [csModel, "Lid"]] as const) {
      await using project = await openProject();
      const { catalog, kinds, writer } = project.backend;

      const model = (await writer.create({
        path: kPath,
        actor: kActor,
        ...content === null ?
          { kind: VOXEL_MODEL_KIND } :
          { converted: (await kinds.convert(VOXEL_MODEL_KIND, ".csmodel", content)).unwrap() }
      })).unwrap();
      await project.backend.flush();

      const texture = catalog.snapshot().assets.find(({ path }) => path === "models/hero.pixelart");
      assert.equal(texture?.kind, PIXEL_ART_KIND);
      const reference = { id: texture.id, kind: PIXEL_ART_KIND };
      assert.deepEqual(catalog.dependencies.listDependencies(model.assetId), [reference]);

      const file = await project.storedModel();
      assert.deepEqual(file.texture, reference);
      assert.deepEqual(file.nodes.map(({ kind, name }) => [kind, name]), [["block", blockName]]);
    }
  });

  test("one room carries the commands its tree accepts to the file", async() => {
    await using project = await openProject({
      [kPath]: VOXEL_MODEL_FILE.encode(createVoxelModelFile({ texture: TEXTURE, blocks: [] }))
    });
    const { backend, eventStore } = project;
    const [record] = backend.catalog.snapshot().assets;
    assert.equal(record.kind, VOXEL_MODEL_KIND);
    assert.deepEqual(backend.catalog.dependencies.listDependencies(record.id), [TEXTURE]);

    const server = new Server();
    backend.attach(server);
    const room = new AssetRoom(VOXEL_MODEL_KIND, record.id).toString();
    const sent: unknown[] = [];
    const connection = server.connect({
      id: "A",
      sendFrame: (frame) => sent.push(decodeFrame(frame).unwrap()),
      close: () => undefined
    }, { subject: "A", role: "default" });
    await connection.receive({ room, kind: "join" });
    for (const command of [
      folderAdded("f"),
      blockAdded("a", "f"),
      { action: "node-renamed", id: "missing", name: "x" } as const,
      blockAdded("b", "missing")
    ]) {
      await connection.receive({ room, kind: "message", payload: networkCommand(command) });
    }
    await backend.flush(record.id);
    await server.close();

    const events = await eventStore.reader.list(record.id);
    assert.equal(events.filter(({ eventType }) => eventType === VOXEL_MODEL_COMMAND).length, 2);
    const stored = await project.storedModel();
    assert.deepEqual(stored.nodes.map(({ id, parentId }) => [id, parentId]), [["f", null], ["a", "f"]]);
    assert.deepEqual(stored.texture, TEXTURE);
    const joined = (sent as { payload?: { type?: string; data?: unknown; }; }[])
      .find(({ payload }) => payload?.type === "snapshot");
    assert.deepEqual(joined?.payload?.data, EMPTY_MODEL);
  });

  test("replays blocks stored before they carried their shape and flip, and keeps those that do", () => {
    const handler = voxelModelAssetKind();
    const state = handler.create("model");
    const { flipAxes: _flipAxes, shape: _shape, ...legacy } = blockNode("old");
    const mirrored = blockNode("plane", null, {
      shape: { type: "plane" },
      flipAxes: { x: true, y: false, z: false }
    });

    for (const node of [legacy, mirrored]) {
      foldAssetEvent(handler, state, {
        eventId: 1,
        assetType: "binary",
        assetId: "model",
        eventType: VOXEL_MODEL_COMMAND,
        eventData: { ...networkCommand(folderAdded("replaced")), node },
        eventVersion: 1,
        actor: kActor,
        createdAt: ""
      });
    }

    assert.deepEqual(state.snapshot().nodes, [blockNode("old"), mirrored]);
  });
});
