// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import type { BlockDefinition } from "../../src/document/blocks/index.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { makeAtlasDef } from "../helpers/atlas.ts";
import { mockTexture } from "../helpers/mockTexture.ts";
import {
  chunkMeshes,
  makeView,
  placeCube,
  type ViewTestOptions
} from "../helpers/view.ts";
import { CUBE_ID as kCubeId } from "../helpers/ids.ts";

// CONSTANTS
const kOtherId = 5;

type ChunkMaterial = (THREE.MeshLambertMaterial | THREE.MeshStandardMaterial) & {
  normalNode?: unknown;
};

function makePairView(
  other: Partial<BlockDefinition> = {},
  options: ViewTestOptions = {}
): VoxelView {
  const view = makeView({
    blocks: [
      makeBlockDef(kCubeId, "cube", { blendGroup: "grass" }),
      makeBlockDef(kOtherId, "cube", other)
    ],
    ...options
  });
  placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
  placeCube(view, "Ground", { x: 1, y: 0, z: 0 }, kOtherId);

  return view;
}

function readMaterials(
  view: VoxelView
): ChunkMaterial[] {
  view.flush();

  return chunkMeshes(view).map(({ material }) => material as ChunkMaterial);
}

function readGold(
  view: VoxelView
): THREE.MeshStandardMaterial | undefined {
  return readMaterials(view).find(
    (material) => material instanceof THREE.MeshStandardMaterial
  );
}

describe("VoxelView - chunk materials", () => {
  it("draws opaque blocks front-sided and blended ones apart, double-sided, on one atlas", () => {
    const [solid, ...others] = readMaterials(makePairView());
    assert.deepEqual(others, []);
    assert.equal(solid.transparent, false);
    assert.equal(solid.depthWrite, true);
    assert.equal(solid.side, THREE.FrontSide);
    const view = makePairView({ alphaMode: "blend" });
    const blended = readMaterials(view).filter(({ transparent }) => transparent);
    assert.equal(chunkMeshes(view).length, 2);
    assert.equal(blended.length, 1);
    assert.equal(blended[0].depthWrite, false);
    assert.equal(blended[0].side, THREE.DoubleSide);
    assert.equal(new Set(readMaterials(view).map(({ map }) => map)).size, 1);
  });

  it("customizes the material of each group", () => {
    for (const materialGroup of ["gold", undefined]) {
      const view = makePairView({ materialGroup }, {
        rendering: {
          material: "standard",
          customizer: (material, _blocksetId, surface) => {
            if (material instanceof THREE.MeshStandardMaterial) {
              material.metalness = surface.materialGroup === "gold" ? 1 : 0;
            }
          }
        }
      });
      const metalness = readMaterials(view).map((material) => (
        material instanceof THREE.MeshStandardMaterial ? material.metalness : null
      ));
      assert.deepEqual(metalness.sort(), materialGroup === undefined ? [0] : [0, 1]);
    }
  });

  it("follows the finish of a document material group, in place once drawn", () => {
    const view = makePairView({ materialGroup: "gold" });
    assert.equal(readGold(view), undefined);
    view.document.defineMaterialGroup({ id: "gold", roughness: 0.3, metalness: 1 });
    const gold = readGold(view);
    assert.deepEqual([gold?.roughness, gold?.metalness], [0.3, 1]);
    assert.equal(readMaterials(view).length, 2);
    view.document.defineMaterialGroup({ id: "gold", emissive: "#ff0000" });
    assert.equal(view.pendingRebuilds, 0);
    assert.equal(readGold(view), gold);
    assert.equal(gold?.emissive.getHexString(), "ff0000");
    view.document.removeMaterialGroup("gold");
    assert.equal(readGold(view), undefined);
  });

  it("remeshes blended faces when a blend group is defined and removed", () => {
    const view = makePairView({ blendGroup: "dirt" }, { blendGroups: [{ id: "grass" }] });
    function countBlended(): number {
      view.flush();

      return chunkMeshes(view).filter(({ name }) => name.endsWith(":blended")).length;
    }
    assert.equal(countBlended(), 0);
    view.document.defineBlendGroup({ id: "dirt" });
    assert.equal(countBlended(), 1);
    view.document.removeBlendGroup("dirt");
    assert.equal(countBlended(), 0);
  });

  it("averages distant tiles unless told otherwise, replacing materials when switched", () => {
    const nearest = makeView({ rendering: { tileMinification: "nearest" } });
    assert.equal(nearest.rendering.tileMinification, "nearest");
    const view = makePairView();
    const [before] = readMaterials(view);
    assert.equal(view.rendering.tileMinification, "average");
    view.rendering.tileMinification = "nearest";
    assert.equal(view.rendering.tileMinification, "nearest");
    assert.notEqual(readMaterials(view)[0], before);
  });

  it("covers masked blocks by alpha once switched on, replacing materials only then", () => {
    const view = makePairView({ alphaMode: "mask" });
    for (const [alphaToCoverage, rebuilds] of [[false, false], [true, true], [true, false]]) {
      const [before] = readMaterials(view);
      view.rendering.alphaToCoverage = alphaToCoverage;
      assert.equal(view.rendering.alphaToCoverage, alphaToCoverage);
      const materials = readMaterials(view);
      assert.equal(materials.includes(before), !rebuilds);
      assert.equal(materials.some((material) => material.alphaToCoverage), alphaToCoverage);
    }
  });

  it("lights chunks with the normal texture loaded next to the atlas", () => {
    const view = makePairView();
    const texture = mockTexture();
    for (const normal of [undefined, mockTexture(), undefined]) {
      view.loadBlockset(makeAtlasDef(), texture, { normal });
      const [{ normalNode }] = readMaterials(view);
      assert.equal(Boolean(normalNode), normal !== undefined);
      assert.equal(view.atlases.requireLoadedAtlas().normal, normal ?? null);
    }
  });
});
