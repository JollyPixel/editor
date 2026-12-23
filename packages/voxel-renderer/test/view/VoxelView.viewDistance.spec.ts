// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import { ViewDistance } from "../../src/view/options/index.ts";
import { makeFakeCollider } from "../helpers/fakes.ts";
import {
  chunkMeshes,
  createView,
  fillChunks,
  makeView,
  outlinedChunkCoords,
  placeCube,
  readChunkCoords,
  type ViewTestOptions
} from "../helpers/view.ts";
import { CHUNK_SIZE as kChunkSize } from "../helpers/ids.ts";

// CONSTANTS
const kNear = { x: 2, y: 2, z: 2 };
const kFar = { x: 14, y: 2, z: 2 };
const kTight = { chunks: 1, hysteresis: 0 };

interface Snapshot {
  built: string;
  visible: string;
  wireframes: string;
  bounds: string;
  chunks: number;
  culled: number;
}

interface Step {
  focus?: typeof kNear;
  viewDistance?: ViewDistance;
  layerVisible?: boolean;
  expected: Partial<Snapshot>;
}

interface Scenario {
  name: string;
  range?: ViewTestOptions["range"];
  textured?: boolean;
  steps: Step[];
}

function makeRow(
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView(options);
  fillChunks(view, "Ground", 4);

  return view;
}

function readColumns(
  coords: string[]
): string {
  return coords.map((coord) => coord.split(",", 1)[0]).sort().join("");
}

function snapshot(
  view: VoxelView
): Snapshot {
  const meshes = chunkMeshes(view);
  const overlay = view.root.getObjectByName("VoxelInspector");
  const { chunks, culledChunks } = view.inspector.mesh.stats;

  return {
    built: readColumns(meshes.map(readChunkCoords)),
    visible: readColumns(meshes.filter(({ visible }) => visible).map(readChunkCoords)),
    wireframes: readColumns(overlay?.children.map(readChunkCoords) ?? []),
    bounds: readColumns(outlinedChunkCoords(view)),
    chunks,
    culled: culledChunks
  };
}

function lastChunk(
  view: VoxelView
) {
  const chunk = view.document.world.findLayer("Ground")?.chunkAt(3, 0, 0);
  assert.ok(chunk);

  return chunk;
}

describe("VoxelView - view distance", () => {
  const hide = { viewDistance: kTight };
  const unload = { viewDistance: kTight, policy: "unload" } as const;
  const scenarios: Scenario[] = [
    {
      name: "hides chunks leaving the view distance and shows them again",
      range: hide,
      steps: [
        { focus: kNear, expected: { built: "01", visible: "01", wireframes: "01", bounds: "01" } },
        {
          focus: kFar,
          expected: {
            built: "0123",
            visible: "23",
            wireframes: "23",
            bounds: "23",
            chunks: 4,
            culled: 2
          }
        },
        { focus: kNear, expected: { visible: "01", wireframes: "01", bounds: "01", culled: 2 } },
        { viewDistance: ViewDistance.Unlimited, expected: { visible: "0123", bounds: "0123", culled: 0 } }
      ]
    },
    {
      name: "keeps the chunks of a layer hidden out of range hidden when they return",
      range: hide,
      steps: [
        { focus: kNear, expected: { built: "01" } },
        { focus: kFar, expected: { built: "0123", visible: "23" } },
        { layerVisible: false, expected: { built: "01", visible: "" } },
        { focus: kNear, expected: { built: "", visible: "", wireframes: "" } }
      ]
    },
    {
      name: "disposes chunks leaving the view distance under the unload policy",
      range: unload,
      steps: [
        { focus: kNear, expected: { built: "01" } },
        { focus: kFar, expected: { built: "23", bounds: "23", chunks: 2 } },
        { focus: kNear, expected: { built: "01" } }
      ]
    },
    {
      name: "applies a widened view distance without waiting for the focus",
      range: hide,
      steps: [
        { focus: kNear, expected: { built: "01" } },
        { viewDistance: new ViewDistance({ chunks: 4, hysteresis: 0 }), expected: { built: "0123" } }
      ]
    },
    {
      name: "meshes every chunk when the view distance is unlimited",
      steps: [{ focus: kNear, expected: { built: "0123" } }]
    },
    {
      name: "meshes every chunk while no focus is set",
      range: hide,
      steps: [{ expected: { built: "0123" } }]
    },
    {
      name: "hides the bounds of meshless chunks",
      range: hide,
      textured: false,
      steps: [
        { focus: kNear, expected: { bounds: "01" } },
        { focus: kFar, expected: { built: "", bounds: "23", chunks: 4, culled: 2 } }
      ]
    },
    {
      name: "unloads the bounds of meshless chunks",
      range: unload,
      textured: false,
      steps: [
        { focus: kNear, expected: { bounds: "01" } },
        { focus: kFar, expected: { bounds: "23", chunks: 2 } }
      ]
    }
  ];
  for (const { name, range, textured = true, steps } of scenarios) {
    it(name, () => {
      const view = (textured ? makeView : createView)({
        chunkSize: kChunkSize,
        layers: ["Ground"],
        range,
        inspector: { mode: "overlay", chunkBounds: true },
        meshing: { budgetMs: 0 }
      });
      fillChunks(view, "Ground", 4);
      for (const [index, { focus, viewDistance, layerVisible, expected }] of steps.entries()) {
        view.focus = focus ?? view.focus;
        view.range.viewDistance = viewDistance ?? view.range.viewDistance;
        if (layerVisible !== undefined) {
          view.layerVisibility.override("Ground", layerVisible);
        }
        view.tick(0);
        assert.partialDeepStrictEqual(snapshot(view), expected, `step ${index}`);
      }
    });
  }

  it("leaves chunks beyond the view distance dirty and meshes their missed edits later", () => {
    const view = makeRow({ range: hide });
    const chunk = lastChunk(view);
    view.focus = kNear;
    view.tick(0);
    placeCube(view, "Ground", { x: 1, y: 5, z: 1 });
    placeCube(view, "Ground", { x: 13, y: 1, z: 0 });
    view.tick(0);
    assert.ok(chunkMeshes(view).some((mesh) => readChunkCoords(mesh) === "0,1,0"));
    assert.equal(chunk.dirty, true);
    view.focus = kFar;
    view.tick(0);
    assert.ok(snapshot(view).built.includes("3"));
    assert.equal(chunk.dirty, false);
    assert.equal(chunk.voxelCount, 2);
  });

  it("skips queued chunks the view distance no longer admits", (t) => {
    let clock = 0;
    t.mock.method(performance, "now", () => clock++);
    const view = makeRow({ range: hide, meshing: { budgetMs: 1 } });
    view.tick(0);
    view.focus = kNear;
    for (let i = 0; i < 4; i++) {
      view.tick(0);
    }
    assert.partialDeepStrictEqual(snapshot(view), { built: "01", visible: "01" });
    assert.equal(lastChunk(view).dirty, true);
  });

  it("keeps colliders for chunks the view distance unloads", () => {
    const { collider, live } = makeFakeCollider();
    const view = makeRow({ range: unload, collider: () => collider });
    view.focus = kNear;
    view.tick(0);
    assert.equal(live.size, 2);
    view.focus = kFar;
    view.tick(0);
    assert.equal(snapshot(view).built, "23");
    assert.equal(live.size, 4);
  });
});
