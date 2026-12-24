// Import Node.js Dependencies
import {
  describe,
  it,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  AssetReference
} from "@jolly-pixel/asset";
import { assertDeclaresSceneComponents } from "@jolly-pixel/asset.common/testing";
import { NormalMapConfig } from "@jolly-pixel/pixel-draw.renderer";
import {
  composeBlockId,
  VoxelDocument,
  VoxelView
} from "@jolly-pixel/voxel.renderer";
import { VOXEL_MAP_ASSET } from "@jolly-pixel/voxel.renderer/engine";
import * as THREE from "three";

// Import Internal Dependencies
import { blocksetAsset, createBlocksetFile } from "#src/asset/blockset.ts";
import { GAME_BLOCKSET, type GameBlockset } from "#src/runtime/GameBlockset.ts";
import {
  BlocksetAtlasBridge,
  BlocksetSurface,
  RUNTIME_COMPONENTS,
  VOXEL_MAP_DEFINITION
} from "#src/runtime/index.ts";
import { makeBlockDef } from "../helpers/blocks.ts";

// CONSTANTS
const kSlot = 2;
const kPackageDir = path.join(import.meta.dirname, "../..");
const kFiles: Record<string, unknown> = {
  "maps/overworld.voxelmap.json": new VoxelDocument({
    blocksets: [
      { id: "terrain", slot: kSlot, asset: blocksetAsset("terrain") },
      { id: "external", src: "textures/wood.png", tileSize: 16 }
    ]
  }).save(),
  "maps/terrain.blockset.json": createBlocksetFile({
    tileSize: 8,
    size: { x: 16, y: 8 },
    blocks: [makeBlockDef(1, "cube", { name: "Grass" })]
  })
};

function paint(
  { pixels }: GameBlockset,
  x: number
): void {
  pixels.applyRemoteCommand({
    action: "stroke",
    metadata: { color: { r: 1, g: 2, b: 3, a: 255 }, positions: [{ x, y: 0 }] }
  });
}

function stubGlobals(
  t: TestContext,
  stubs: Record<string, unknown>
): void {
  for (const [name, value] of Object.entries(stubs)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => {
      Reflect.deleteProperty(globalThis, name);
      if (previous !== undefined) {
        Object.defineProperty(globalThis, name, previous);
      }
    });
  }
}

async function loadMap(
  t: TestContext
) {
  const frames: (() => void)[] = [];
  const canvasContext = {
    createImageData: (width: number, height: number) => {
      return { data: new Uint8ClampedArray(width * height * 4) };
    },
    putImageData: () => undefined
  };
  stubGlobals(t, {
    ProgressEvent: Event,
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
    cancelAnimationFrame: () => undefined,
    document: {
      createElement: () => {
        return {
          addEventListener: () => undefined,
          getContext: () => canvasContext
        };
      }
    }
  });

  const manager = new THREE.LoadingManager().setURLModifier(
    (url) => `data:application/json,${encodeURIComponent(JSON.stringify(kFiles[url]))}`
  );
  const loaders = new AssetLoaderRegistry();
  for (const { type, create } of RUNTIME_COMPONENTS.loaders ?? []) {
    loaders.register(type, create(manager));
  }
  const assets = new AssetCoordinator({
    catalog: new AssetCatalog([
      new AssetRecord({ id: "map", kind: "voxelmap", path: "maps/overworld.voxelmap.json" }),
      new AssetRecord({ id: "terrain", kind: "blockset", path: "maps/terrain.blockset.json" })
    ]),
    loaders
  });

  return {
    map: await assets.load(new AssetReference("map", VOXEL_MAP_ASSET)),
    terrain: await assets.load(new AssetReference("terrain", GAME_BLOCKSET)),
    runFrame: () => frames.splice(0).forEach((frame) => frame())
  };
}

describe("RUNTIME_COMPONENTS", () => {
  it("matches the scene components the package declares", () => {
    assertDeclaresSceneComponents(kPackageDir, RUNTIME_COMPONENTS);
  });

  it("uses physics only for a voxel map whose collision is on", () => {
    const usesPhysics = RUNTIME_COMPONENTS.usesPhysics?.[VOXEL_MAP_DEFINITION.type];

    assert.deepEqual(
      [usesPhysics?.({ collision: true }), usesPhysics?.({}), usesPhysics?.({ collision: "yes" })],
      [true, false, false]
    );
  });

  it("loads a voxel map and keeps the atlas of its blockset current while attached", async(t) => {
    const { map, terrain, runFrame } = await loadMap(t);
    let requests = 0;
    const view = new VoxelView(map.document, { requestFrame: () => requests++ });
    const atlasDef = { tileSize: 8, cols: 2, rows: 1 };

    assert.equal(map.document.blocks.get(composeBlockId(kSlot, 1))?.name, "Grass");
    const detach = map.attach?.(view);
    assert.partialDeepStrictEqual(view.atlases.get("terrain")?.def, atlasDef);
    assert.equal(view.atlases.get("terrain")?.normal, null);

    const texture = view.atlases.get("terrain")?.texture;
    const version = texture?.version ?? 0;
    requests = 0;
    paint(terrain, 0);
    runFrame();
    assert.equal(texture?.version, version + 1);
    assert.equal(requests, 1);

    terrain.blockset.resizeTiles(4);
    terrain.pixels.applyRemoteCommand({
      action: "normal-map-toggled",
      metadata: { config: NormalMapConfig.create().toJSON() }
    });
    runFrame();
    assert.partialDeepStrictEqual(view.atlases.get("terrain")?.def, { tileSize: 4, cols: 4, rows: 2 });
    assert.ok(view.atlases.get("terrain")?.normal);

    terrain.blockset.resizeTiles(32);
    runFrame();
    assert.equal(view.atlases.get("terrain")?.def.tileSize, 4);

    detach?.();
    terrain.blockset.resizeTiles(8);
    const last = view.atlases.get("terrain")?.texture;
    const lastVersion = last?.version;
    runFrame();
    assert.equal(view.atlases.get("terrain")?.texture, last);
    assert.equal(last?.version, lastVersion);
  });

  it("a bridge moves to the atlas of the definition it is given", async(t) => {
    const { map, terrain } = await loadMap(t);
    const view = new VoxelView(map.document);
    const definition = { id: "terrain", slot: kSlot, asset: blocksetAsset("terrain") };
    const bridge = new BlocksetAtlasBridge({
      view,
      surface: new BlocksetSurface(terrain),
      definition
    });
    const terrainAtlas = view.atlases.get("terrain");

    bridge.update({ ...definition });
    assert.equal(view.atlases.get("terrain"), terrainAtlas);
    assert.equal(view.atlases.get("rock"), undefined);

    bridge.update({ ...definition, id: "rock", slot: 5 });
    assert.equal(view.atlases.get("rock")?.def.tileSize, 8);
  });

  it("a surface groups the changes of a frame, then settles, and stops once disposed", async(t) => {
    const { terrain, runFrame } = await loadMap(t);
    const surface = new BlocksetSurface(terrain);
    const events: unknown[] = [];
    for (const name of ["reset", "changed", "settled"] as const) {
      surface.on(name, (bounds?: object) => events.push(bounds === undefined ? name : [name, bounds]));
    }

    paint(terrain, 1);
    paint(terrain, 3);
    runFrame();
    paint(terrain, 5);
    runFrame();
    runFrame();
    assert.deepEqual(events.splice(0), [
      ["changed", { x: 1, y: 0, width: 3, height: 1 }],
      ["changed", { x: 5, y: 0, width: 1, height: 1 }],
      ["settled", { x: 1, y: 0, width: 5, height: 1 }]
    ]);

    paint(terrain, 1);
    terrain.blockset.resizeTiles(4);
    runFrame();
    runFrame();
    assert.deepEqual(events.splice(0), ["reset"]);

    paint(terrain, 1);
    surface.dispose();
    runFrame();
    paint(terrain, 2);
    runFrame();
    assert.deepEqual(events, []);
  });
});
