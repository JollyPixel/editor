// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { BlockDefinition } from "../../src/document/blocks/index.ts";
import type { VoxelView } from "../../src/view/VoxelView.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import {
  chunkMeshes,
  makeView,
  placeCube
} from "../helpers/view.ts";
import { expandPulled } from "../helpers/pulledFaces.ts";
import {
  CUBE_ID as kCubeId,
  LEAVES_ID as kLeavesId
} from "../helpers/ids.ts";

function dirtyChunkXs(
  view: VoxelView
): number[] {
  return [...view.document.world.chunks()]
    .filter(({ chunk }) => chunk.dirty)
    .map(({ chunk }) => chunk.cx)
    .sort((left, right) => left - right);
}

function readOriginUvs(
  view: VoxelView
): number[] {
  const mesh = chunkMeshes(view).find(({ name }) => name.includes("0,0,0"));
  assert.ok(mesh);

  return Array.from(expandPulled(mesh.geometry).getAttribute("uv").array);
}

function makeRowView(): VoxelView {
  const view = makeView();
  view.document.defineBlock(makeBlockDef(kLeavesId, "cube"));
  placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
  placeCube(view, "Ground", { x: 4, y: 0, z: 0 }, kLeavesId);
  placeCube(view, "Ground", { x: 12, y: 0, z: 0 }, kLeavesId);
  view.tick(0);

  return view;
}

describe("VoxelView - block redefinition", () => {
  it("remeshes only the chunks whose geometry the new definition changes", () => {
    const tile = { col: 1, row: 0 };
    const cases: [
      name: string,
      before: Partial<BlockDefinition> | null,
      after: Partial<BlockDefinition>,
      dirty: number[]
    ][] = [
      ["tiles in another blockset", null, { defaultTexture: tile }, [0]],
      ["a turned tile", {}, { defaultTexture: { col: 0, row: 0, rotation: 1 } }, [0]],
      ["no more occlusion", null, { alphaMode: "mask" }, [0, 1]],
      ["a moved tile of a blended block", { blendGroup: "grass" }, {
        blendGroup: "grass",
        defaultTexture: tile
      }, [0, 1]],
      ["name and properties", {}, { name: "Renamed", properties: { hardness: 3 } }, []],
      ["a moved tile", {}, { name: "Renamed", defaultTexture: tile }, []]
    ];
    for (const [name, before, after, dirty] of cases) {
      const view = makeRowView();
      if (before !== null) {
        view.document.defineBlock(makeBlockDef(kCubeId, "cube", before));
        view.tick(0);
      }
      const uvs = readOriginUvs(view);
      view.document.defineBlock(makeBlockDef(kCubeId, "cube", after));
      assert.deepEqual(dirtyChunkXs(view), dirty, name);
      if (name === "a moved tile") {
        assert.notDeepEqual(readOriginUvs(view), uvs);
      }
    }
  });

  it("remeshes nothing for a block no voxel uses or a new block order", () => {
    const view = makeRowView();
    view.document.defineBlock(makeBlockDef(9, "cube"));
    view.document.moveBlock(kCubeId, 1);
    assert.deepEqual(dirtyChunkXs(view), []);
  });

  it("remeshes the bordering chunks when a block is removed, by a peer too", () => {
    for (const origin of ["local", "remote"] as const) {
      const view = makeRowView();
      view.document.applyCommand({ action: "block-removed", blockId: kLeavesId }, { origin });
      assert.deepEqual(dirtyChunkXs(view), [0, 1, 3], origin);
    }
    const view = makeRowView();
    for (const [x, y, z] of [[0, 4, 0], [0, -4, 0], [0, 0, 4], [0, 0, -4], [0, 8, 0], [0, 0, 8]]) {
      placeCube(view, "Ground", { x, y, z }, kLeavesId);
    }
    view.tick(0);
    view.document.applyCommand({ action: "block-removed", blockId: kCubeId });
    assert.deepEqual(dirtyChunkXs(view), [0, 0, 0, 0, 0, 1], "on every side");
  });
});
