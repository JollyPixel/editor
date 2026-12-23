// Import Node.js Dependencies
import {
  afterEach,
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import type { BlockDefinition } from "../../src/document/blocks/index.ts";
import {
  chunkMeshes,
  disposeViews,
  makeView,
  placeCube,
  type ViewTestOptions
} from "../helpers/view.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { makeLogger } from "../helpers/fakes.ts";
import {
  CUBE_ID,
  LEAVES_ID,
  RAMP_ID,
  STAIR_ID
} from "../helpers/ids.ts";
import {
  inProcessWorkers,
  meshInWorkers,
  meshSnapshot
} from "../helpers/meshWorkers.ts";

// CONSTANTS
const kGround = "Ground";
const kWater = "Water";
const kSandId = 5;
const kSlabBottomId = 6;
const kSlabTopId = 7;

function worldBlocks(
  blendGroups: Partial<Record<number, string>> = {}
): BlockDefinition[] {
  return [
    makeBlockDef(CUBE_ID, "cube", { blendGroup: blendGroups[CUBE_ID] }),
    makeBlockDef(RAMP_ID, "ramp"),
    makeBlockDef(STAIR_ID, "stair"),
    makeBlockDef(LEAVES_ID, "cube", { alphaMode: "mask" }),
    makeBlockDef(kSandId, "cube", {
      defaultTexture: { col: 1, row: 0 },
      blendGroup: blendGroups[kSandId]
    }),
    makeBlockDef(kSlabBottomId, "slabBottom"),
    makeBlockDef(kSlabTopId, "slabTop", { alphaMode: "mask" })
  ];
}

function makeWorldView(
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView({
    layers: [kGround, kWater],
    blocks: worldBlocks(),
    ...options
  });
  for (let cell = 0; cell < 12 * 9; cell++) {
    const [x, z] = [(cell % 12) - 3, Math.floor(cell / 12) - 2];
    placeCube(view, kGround, { x, y: 0, z }, ((x * 3) + z) % 7 === 0 ? kSandId : CUBE_ID);
    if ((x + z) % 3 === 0) {
      placeCube(view, kGround, { x, y: 1, z }, RAMP_ID);
    }
    if ((x * z) % 5 === 1) {
      placeCube(view, kGround, { x, y: 2, z }, STAIR_ID);
    }
    if (x === z) {
      placeCube(view, kGround, { x, y: 3, z }, LEAVES_ID);
    }
  }
  for (let x = 0; x < 6; x++) {
    placeCube(view, kWater, { x, y: 1, z: 5 });
  }
  for (const blockId of [kSlabBottomId, kSlabTopId]) {
    for (let x = 2; x < 5; x++) {
      view.document.world.placeVoxel(kGround, {
        position: { x, y: 4, z: 1 },
        blockId,
        merge: true
      });
    }
  }
  view.document.world.placeLayer(kWater, { x: 0, y: 1, z: 0 });

  return view;
}

function makeOffloaded(
  options: ViewTestOptions = {}
) {
  const workers = inProcessWorkers();
  const view = makeWorldView({
    ...options,
    meshing: { workers: { createWorker: workers.createWorker, count: 2 } }
  });
  view.init();

  return { view, workers };
}

function assertDrawsLikeMainThread(
  view: VoxelView,
  options: ViewTestOptions = {},
  edit: (view: VoxelView) => void = () => undefined
): void {
  const expected = makeWorldView(options);
  edit(expected);
  expected.init();
  assert.deepEqual(meshSnapshot(view), meshSnapshot(expected));
}

describe("VoxelView - mesh workers", () => {
  afterEach(disposeViews);

  it("builds the main-thread geometry, deferring init to the workers", async() => {
    const cases: ViewTestOptions[] = [
      {},
      { lighting: { ambientOcclusion: 1 } },
      {
        blocks: worldBlocks({ [CUBE_ID]: "ground", [kSandId]: "sand" }),
        blendGroups: [{ id: "ground" }, { id: "sand", pattern: "bayer" }]
      }
    ];
    for (const options of cases) {
      const { view, workers } = makeOffloaded(options);
      assert.equal(chunkMeshes(view).length, 0);
      view.tick(0);
      assert.ok(view.pendingRebuilds > 0);
      await meshInWorkers(view);
      assert.equal(view.pendingRebuilds, 0);
      assert.ok(workers.requests.some(({ type }) => type === "build"));
      assertDrawsLikeMainThread(view, options);
      const blends = [...meshSnapshot(view).values()]
        .flat()
        .flatMap(({ neighbours }) => neighbours)
        .some((entry) => entry !== null);
      assert.equal(blends, options.blendGroups !== undefined);
    }
  });

  it("rebuilds a chunk edited while its worker build runs", async() => {
    const { view } = makeOffloaded();
    await meshInWorkers(view);
    const position = { x: 1, y: 0, z: 1 };
    placeCube(view, kGround, { x: 1, y: 5, z: 1 });
    view.tick(0);
    view.document.world.removeVoxel(kGround, { position });
    await meshInWorkers(view);
    assertDrawsLikeMainThread(view, {}, (expected) => {
      placeCube(expected, kGround, { x: 1, y: 5, z: 1 });
      expected.document.world.removeVoxel(kGround, { position });
    });
  });

  it("rebuilds a chunk whose finished build read a neighbour edited since", async() => {
    const { view, workers } = makeOffloaded();
    await meshInWorkers(view);
    const sent = workers.requests.length;
    placeCube(view, kGround, { x: 1, y: 2, z: 1 });
    view.tick(0);
    await setImmediate();
    placeCube(view, kGround, { x: 5, y: 2, z: 1 });
    await meshInWorkers(view);
    const originBuilds = workers.requests.slice(sent).filter(
      (request) => request.type === "build" &&
        request.members.some(({ cx, cy, cz }) => cx === 0 && cy === 0 && cz === 0)
    );
    assert.equal(originBuilds.length, 2);
    assertDrawsLikeMainThread(view, {}, (expected) => {
      placeCube(expected, kGround, { x: 1, y: 2, z: 1 });
      placeCube(expected, kGround, { x: 5, y: 2, z: 1 });
    });
  });

  it("flushes synchronously and ignores the builds still running", async() => {
    const { view } = makeOffloaded();
    view.tick(0);
    view.flush();
    assert.equal(view.pendingRebuilds, 0);
    assertDrawsLikeMainThread(view);
    await meshInWorkers(view);
    assertDrawsLikeMainThread(view);
  });

  it("rebuilds chunks whose running build used replaced block definitions", async() => {
    const redefined = makeBlockDef(CUBE_ID, "cube", {
      defaultTexture: { col: 1, row: 0 }
    });
    const { view } = makeOffloaded();
    view.tick(0);
    view.document.blocks.register(redefined);
    await meshInWorkers(view);
    assertDrawsLikeMainThread(view, {}, (expected) => {
      expected.document.blocks.register(redefined);
    });
  });

  it("leaves one core to the main thread by default", (t) => {
    for (const [cores, expected] of [[1, 1], [4, 3]]) {
      t.mock.getter(Object.getPrototypeOf(navigator), "hardwareConcurrency", () => cores);
      const createWorker = t.mock.fn(inProcessWorkers().createWorker);
      const view = makeView({ meshing: { workers: { createWorker } } });
      placeCube(view, kGround, { x: 0, y: 0, z: 0 });
      view.tick(0);
      assert.equal(createWorker.mock.callCount(), expected, `${cores} cores`);
      t.mock.restoreAll();
    }
  });

  it("falls back to the main thread when a worker crashes", () => {
    const errors: string[] = [];
    const logger = makeLogger();
    logger.error = (message) => void errors.push(message);
    const { view, workers } = makeOffloaded({ logger });
    view.tick(0);
    workers.crash();
    view.tick(0);
    assert.equal(errors.length, 1);
    assert.equal(view.pendingRebuilds, 0);
    assertDrawsLikeMainThread(view);
  });

  it("stays on the main thread without cross-origin isolation", (t) => {
    Object.defineProperty(globalThis, "crossOriginIsolated", {
      value: false,
      configurable: true
    });
    t.after(() => Reflect.deleteProperty(globalThis, "crossOriginIsolated"));
    const warnings: string[] = [];
    const { view, workers } = makeOffloaded({ logger: makeLogger(warnings) });
    assert.equal(warnings.length, 1);
    assert.ok(chunkMeshes(view).length > 0);
    assert.equal(workers.requests.length, 0);
  });
});
