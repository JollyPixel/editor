// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  AssetReference
} from "@jolly-pixel/asset";
import { ChunkCoord } from "@jolly-pixel/terrain.renderer";
import { TERRAIN_SOURCE } from "@jolly-pixel/terrain.renderer/engine";
import * as THREE from "three";

// Import Internal Dependencies
import { TerrainPack } from "#src/asset/TerrainPack.ts";
import { RUNTIME_COMPONENTS } from "#src/runtime/index.ts";
import { material } from "../helpers/terrain.ts";
import { stripModel } from "../helpers/packedTerrain.ts";

// CONSTANTS
const kTerrainPath = "maps/island.terrain.json";
const kTexturePath = "textures/grass.png";

class FakeProgressEvent extends Event {
  readonly lengthComputable = false;
  readonly loaded = 0;
  readonly total = 0;
}

describe("TerrainLoader", () => {
  const previous = globalThis.ProgressEvent;
  before(() => {
    globalThis.ProgressEvent = FakeProgressEvent;
  });
  after(() => {
    globalThis.ProgressEvent = previous;
  });

  it("reads the built terrain and the textures of its materials", async() => {
    const model = stripModel(2, [
      material("grass", 0, {
        albedo: { id: "grass-texture", kind: "texture" },
        normal: { id: "deleted-texture", kind: "texture" }
      })
    ]);
    const files: Record<string, Uint8Array> = {
      [kTerrainPath]: TerrainPack.capture(model).toBytes(),
      [kTexturePath]: new Uint8Array([1, 2, 3])
    };
    const read: string[] = [];
    const manager = new THREE.LoadingManager().setURLModifier((url) => {
      read.push(url);

      return `data:application/octet-stream;base64,${Buffer.from(files[url]).toString("base64")}`;
    });
    const loaders = new AssetLoaderRegistry();
    for (const definition of RUNTIME_COMPONENTS.loaders ?? []) {
      loaders.register(definition.type, definition.create(manager));
    }
    const coordinator = new AssetCoordinator({
      catalog: new AssetCatalog([
        new AssetRecord({ id: "island", kind: "terrain", path: kTerrainPath }),
        new AssetRecord({ id: "grass-texture", kind: "texture", path: kTexturePath })
      ]),
      loaders
    });

    const source = await coordinator.load(new AssetReference("island", TERRAIN_SOURCE));
    const opened = source.open();
    opened.follow(new ChunkCoord(0, 0));

    assert.equal(opened.terrain.chunk(new ChunkCoord(1, 0))?.height(0, 0), 1);
    assert.deepEqual(read, [kTerrainPath, kTexturePath]);
  });
});
