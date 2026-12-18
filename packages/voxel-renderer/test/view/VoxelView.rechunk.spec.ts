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
const kViews = new Set<VoxelView>();

function emptyTerrain(
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView({
    layers: [kLayer],
    blocks: [
      makeBlockDef(CUBE_ID, "cube"),
      makeBlockDef(kGlowId, "cube", { materialGroup: "glow" })
    ],
    materialGroups: [{ id: "glow", lightLevel: 15 }],
    ...options
  });
  kViews.add(view);

  return view;
}

function terrain(
  options: ViewTestOptions = {}
): VoxelView {
  const view = emptyTerrain(options);
  for (let x = -6; x < 40; x++) {
    for (let z = 0; z < 5; z++) {
      placeCube(view, kLayer, { x, y: 0, z });
    }
  }
  placeCube(view, kLayer, { x: 1, y: 1, z: 1 }, kGlowId);

  return view;
}

function lights(
  view: VoxelView
): Record<string, number[]> {
  return Object.fromEntries(
    chunkMeshes(view)
      .map((mesh): [string, THREE.Texture | null] => [
        readChunkCoords(mesh),
        (mesh.geometry as PulledChunkGeometry).light
      ])
      .filter((entry): entry is [string, THREE.Data3DTexture] => (
        entry[1] instanceof THREE.Data3DTexture
      ))
      .map(([coords, { image }]) => [coords, Array.from(image.data ?? [])])
  );
}

describe("VoxelView - another chunk size", () => {
  afterEach(() => {
    for (const view of kViews) {
      view.dispose();
    }
    kViews.clear();
  });

  for (const chunkSize of [2, 16]) {
    it(`draws a re-chunked world as one built at ${chunkSize}`, () => {
      const view = terrain();
      const expected = terrain({ chunkSize });
      view.flush();
      expected.flush();

      view.document.world.rechunk(chunkSize);
      view.flush();

      assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
      assert.notDeepEqual(lights(expected), {});
      assert.deepEqual(lights(view), lights(expected));
    });
  }

  it("draws a loaded world in the chunk size it was saved with", () => {
    const saved = terrain({ chunkSize: 16 }).document.save();
    const view = terrain();
    const expected = emptyTerrain({ chunkSize: 16 });
    view.flush();

    for (const target of [view, expected]) {
      target.load(saved);
      target.flush();
    }

    assert.equal(view.document.chunkSize, 16);
    assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
    assert.deepEqual(lights(view), lights(expected));
  });

  it("drops the worker meshes still building for the old size", async() => {
    const workers = inProcessWorkers();
    const view = terrain({
      meshing: {
        workers: {
          createWorker: workers.createWorker,
          count: 1
        }
      }
    });
    const expected = terrain({ chunkSize: 16 });
    expected.flush();

    view.tick(0);
    view.document.world.rechunk(16);
    await meshInWorkers(view);

    assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
  });

  it("redraws coarse meshes at the new size", () => {
    const range = { coarseDistances: [2] };
    const view = terrain({ range });
    const expected = terrain({ chunkSize: 2, range });
    for (const target of [view, expected]) {
      target.focus = { x: 0, y: 0, z: 0 };
      target.flush();
    }

    view.document.world.rechunk(2);
    view.flush();

    assert.deepEqual(
      [...meshSnapshot(view).keys()].sort(),
      [...meshSnapshot(expected).keys()].sort()
    );
  });

  it("removes the collision of the old chunks", () => {
    const fake = makeFakeCollider();
    const view = terrain({ collider: () => fake.collider });
    const expected = makeFakeCollider();
    const other = terrain({
      chunkSize: 16,
      collider: () => expected.collider
    });
    view.flush();
    other.flush();

    view.document.world.rechunk(16);
    view.flush();

    assert.deepEqual([...fake.live].sort(), [...expected.live].sort());
  });

  it("removes the collision of chunks a loaded world lacks", () => {
    const fake = makeFakeCollider();
    const view = terrain({ collider: () => fake.collider });
    view.flush();
    const saved = view.document.save();
    saved.layers = [];

    view.load(saved);
    view.flush();

    assert.deepEqual([...fake.live], []);
  });
});
