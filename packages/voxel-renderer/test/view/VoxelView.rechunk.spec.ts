// Import Node.js Dependencies
import {
  afterEach,
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import type { PulledChunkGeometry } from "../../src/view/meshing/index.ts";
import {
  chunkMeshes,
  disposeViews,
  makeView,
  placeCube,
  readChunkCoords,
  type ViewTestOptions
} from "../helpers/view.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { makeFakeCollider } from "../helpers/fakes.ts";
import { CUBE_ID } from "../helpers/ids.ts";
import {
  inProcessWorkers,
  meshInWorkers,
  meshSnapshot
} from "../helpers/meshWorkers.ts";

// CONSTANTS
const kLayer = "Ground";
const kGlowId = 7;

function makeTerrain(
  options: ViewTestOptions = {}
) {
  const { collider, live } = makeFakeCollider();
  const view = makeView({
    blocks: [
      makeBlockDef(CUBE_ID, "cube"),
      makeBlockDef(kGlowId, "cube", { materialGroup: "glow" })
    ],
    materialGroups: [{ id: "glow", lightLevel: 15 }],
    collider: () => collider,
    ...options
  });
  for (let x = -6; x < 40; x++) {
    for (let z = 0; z < 5; z++) {
      placeCube(view, kLayer, { x, y: 0, z });
    }
  }
  placeCube(view, kLayer, { x: 1, y: 1, z: 1 }, kGlowId);
  view.focus = { x: 0, y: 0, z: 0 };

  return { view, live };
}

function readLights(
  view: VoxelView
): Record<string, number[]> {
  return Object.fromEntries(chunkMeshes(view).flatMap((mesh) => {
    const { light } = mesh.geometry as PulledChunkGeometry;

    return light instanceof THREE.Data3DTexture ?
      [[readChunkCoords(mesh), Array.from(light.image.data ?? [])]] :
      [];
  }));
}

describe("VoxelView - another chunk size", () => {
  afterEach(disposeViews);

  it("draws, lights and collides a re-chunked world as one built at that size", () => {
    for (const [chunkSize, range] of [
      [2, {}],
      [16, {}],
      [2, { coarseDistances: [2] }]
    ] as const) {
      const message = `${chunkSize} ${JSON.stringify(range)}`;
      const { view, live } = makeTerrain({ range });
      const expected = makeTerrain({ chunkSize, range });
      view.flush();
      expected.view.flush();
      view.document.world.rechunk(chunkSize);
      view.flush();
      assert.deepEqual(meshSnapshot(view), meshSnapshot(expected.view), message);
      assert.notDeepEqual(readLights(view), {});
      assert.deepEqual(readLights(view), readLights(expected.view), message);
      assert.deepEqual(live, expected.live, message);
    }
  });

  it("draws a loaded world in the chunk size it was saved with", () => {
    const saved = makeTerrain({ chunkSize: 16 }).view.document.save();
    const { view, live } = makeTerrain();
    const expected = makeTerrain({ chunkSize: 16 }).view;
    view.flush();
    for (const target of [view, expected]) {
      target.load(saved);
      target.flush();
    }
    assert.equal(view.document.chunkSize, 16);
    assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
    assert.deepEqual(readLights(view), readLights(expected));
    view.load({ ...saved, layers: [] });
    view.flush();
    assert.equal(live.size, 0);
  });

  it("drops the worker meshes still building for the old size", async() => {
    const { createWorker } = inProcessWorkers();
    const { view } = makeTerrain({
      meshing: { workers: { createWorker, count: 1 } }
    });
    const expected = makeTerrain({ chunkSize: 16 }).view;
    expected.flush();
    view.tick(0);
    view.document.world.rechunk(16);
    await meshInWorkers(view);
    assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
  });
});
