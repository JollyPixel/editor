// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetRoom } from "@jolly-pixel/asset";
import { createAssetBackend } from "@jolly-pixel/asset-server";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import * as EventStore from "@jolly-pixel/event-store";
import { Server } from "@jolly-pixel/network";
import { decodeVoxelWorld, encodeVoxelWorld } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BLOCKSET_FILE,
  blocksetAsset,
  blocksetAssetKind,
  createVoxelMapFile,
  VOXEL_MAP_COMMAND,
  VOXEL_MAP_KIND,
  voxelMapAssetKind,
  VoxelMapState
} from "#src/index.ts";
import { patchCommand, type Header } from "../helpers/commands.ts";
import { FoldedAsset } from "../helpers/FoldedAsset.ts";

// CONSTANTS
const kPath = "maps/overworld.voxelmap.json";
const kPosition = { x: 2, y: 1, z: 3 };

async function openBackend(
  files: ConstructorParameters<typeof MemoryAssetSource>[0] = []
) {
  const eventStore = EventStore.persistence.memory();
  const source = new MemoryAssetSource(files);
  const backend = await createAssetBackend({
    source,
    eventStore,
    handlers: [
      voxelMapAssetKind({ chunkSize: 16 }),
      blocksetAssetKind({ tileSize: 16, defaultGrid: { x: 4, y: 2 } })
    ],
    snapshot: { delay: 1_000, maxDelay: 5_000 },
    reconcile: { watch: false }
  });

  return {
    eventStore,
    backend,
    async storedMap(path = kPath): Promise<VoxelMapState> {
      const state = new VoxelMapState(16);
      state.load(decodeVoxelWorld(await source.read(path)));

      return state;
    },
    source,
    async [Symbol.asyncDispose]() {
      await backend[Symbol.asyncDispose]();
      await eventStore[Symbol.asyncDispose]();
    }
  };
}

async function openSeededMap() {
  const file = createVoxelMapFile({ chunkSize: 16 });
  const project = await openBackend([[kPath, encodeVoxelWorld(file)]]);
  const { backend, eventStore } = project;
  const [record] = backend.catalog.snapshot().assets;
  const server = new Server();
  backend.attach(server);
  const room = new AssetRoom(VOXEL_MAP_KIND, record.id).toString();

  return {
    ...project,
    record,
    async join(clientId: string) {
      const connection = server.connect({
        id: clientId,
        sendFrame: () => void 0,
        close: () => void 0
      }, { subject: clientId, role: "default" });
      await connection.receive({ room, kind: "join" });

      return (blockId: number, header: Partial<Header> = {}) => connection.receive({
        room,
        kind: "message",
        payload: patchCommand([2, 1, 3, blockId, 0], { clientId, ...header }, file.layers[0].id)
      });
    },
    async commandEvents() {
      return (await eventStore.reader.list(record.id))
        .filter(({ eventType }) => eventType === VOXEL_MAP_COMMAND);
    },
    async [Symbol.asyncDispose]() {
      await server.close();
      await project[Symbol.asyncDispose]();
    }
  };
}

describe("voxel-map asset kind over a real back-end", () => {
  test("edits reach the file after the delay, and a cold replay agrees with it", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using map = await openSeededMap();
    const place = await map.join("A");

    await place(5);

    assert.equal(map.record.kind, VOXEL_MAP_KIND);
    assert.equal((await map.commandEvents()).length, 1);
    assert.equal((await map.storedMap()).world.voxelAt(kPosition), undefined);

    t.mock.timers.tick(1_000);
    await map.backend.flush(map.record.id);

    const replayed = new FoldedAsset(voxelMapAssetKind({ chunkSize: 16 }));
    for (const event of await map.eventStore.reader.list(map.record.id)) {
      replayed.fold(event);
    }
    const stored = await map.storedMap();
    assert.equal(stored.world.voxelAt(kPosition)?.blockId, 5);
    assert.deepEqual(replayed.state.toJSON(), stored.toJSON());
  });

  test("a command losing conflict resolution is never appended", async() => {
    await using map = await openSeededMap();
    const placeA = await map.join("A");
    const placeB = await map.join("B");

    await placeA(5, { timestamp: 2_000 });
    await placeB(9, { basis: 0 });

    assert.equal((await map.commandEvents()).length, 1);
  });

  test("a map created without content links a new blockset of the same name", async() => {
    await using project = await openBackend();
    const { catalog, writer } = project.backend;

    const map = (await writer.create({
      path: "maps/new.voxelmap.json",
      kind: VOXEL_MAP_KIND,
      actor: { type: "user", id: "alice" }
    })).unwrap();
    await project.backend.flush();

    const blockset = catalog.snapshot().assets
      .find(({ path }) => path === "maps/new.blockset.json");
    assert.ok(blockset);
    const link = blocksetAsset(blockset.id);
    assert.deepEqual(catalog.dependencies.listDependencies(map.assetId), [link]);
    assert.deepEqual(catalog.dependencies.listDependents(blockset.id), [map.assetId]);
    assert.deepEqual((await project.storedMap("maps/new.voxelmap.json")).dependencies(), [link]);
    assert.deepEqual(
      BLOCKSET_FILE.decode(await project.source.read(blockset.path)).pixels.size,
      { x: 64, y: 32 }
    );
  });
});
