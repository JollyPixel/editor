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
  readChunkCoords
} from "../helpers/view.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { CUBE_ID } from "../helpers/ids.ts";
import { expandPulled } from "../helpers/pulledFaces.ts";

// CONSTANTS
const kGlowId = 7;
const kGlowPosition = { x: 1, y: 0, z: 1 };

function makeGlowingView(
  lightLevel = 15
): VoxelView {
  const view = makeView({
    blocks: [
      makeBlockDef(CUBE_ID, "cube"),
      makeBlockDef(kGlowId, "cube", { materialGroup: "glow" })
    ],
    materialGroups: [{ id: "glow", lightLevel }]
  });
  placeCube(view, "Ground", kGlowPosition, kGlowId);
  placeCube(view, "Ground", { x: 12, y: 0, z: 1 });
  placeCube(view, "Ground", { x: 40, y: 0, z: 1 });
  view.flush();

  return view;
}

function removeGlow(
  view: VoxelView
): void {
  view.document.world.removeVoxel("Ground", { position: kGlowPosition });
  view.tick(0);
}

function resolveChunk(
  view: VoxelView,
  coords: string
): THREE.Mesh {
  const mesh = chunkMeshes(view).find((candidate) => readChunkCoords(candidate) === coords);
  assert.ok(mesh, `chunk ${coords} must be meshed`);

  return mesh;
}

function readLight(
  view: VoxelView,
  coords: string
): number[] | null {
  const { light } = resolveChunk(view, coords).geometry as PulledChunkGeometry;

  return light instanceof THREE.Data3DTexture ? Array.from(light.image.data ?? []) : null;
}

function isShaded(
  view: VoxelView
): boolean {
  return chunkMeshes(view).some(({ geometry }) => {
    const normals = expandPulled(geometry).getAttribute("normal");

    return normals.array.some((value, index) => index % 4 === 3 && value !== 127);
  });
}

describe("VoxelView - ambient occlusion", () => {
  afterEach(disposeViews);

  it("bakes at a strength clamped to 0-1, rebuilding chunks only when switched", () => {
    const view = makeView();
    placeCube(view, "Ground", { x: 1, y: 0, z: 1 });
    placeCube(view, "Ground", { x: 2, y: 1, z: 1 });
    view.tick(0);
    assert.equal(view.lighting.ambientOcclusion, 0);
    assert.equal(isShaded(view), false);
    for (const [assigned, strength, rebuilds] of [
      [4, 1, true],
      [0.8, 0.8, false],
      [-1, 0, true]
    ] as const) {
      view.lighting.ambientOcclusion = assigned;
      assert.equal(view.lighting.ambientOcclusion, strength);
      const dirty = [...view.document.world.chunks()].some(({ chunk }) => chunk.dirty);
      assert.equal(dirty, rebuilds, `strength ${assigned}`);
      view.tick(0);
      assert.equal(isShaded(view), strength > 0);
    }
  });

  it("bakes occlusion when constructed with a strength", () => {
    const view = makeView({ lighting: { ambientOcclusion: 0.6 } });
    placeCube(view, "Ground", { x: 1, y: 0, z: 1 });
    placeCube(view, "Ground", { x: 2, y: 1, z: 1 });
    view.tick(0);
    assert.equal(view.lighting.ambientOcclusion, 0.6);
    assert.equal(isShaded(view), true);
  });
});

describe("VoxelView - block light", () => {
  afterEach(disposeViews);

  it("lights the chunks a glowing block reaches until it goes, without rebuilding them", () => {
    const view = makeGlowingView();
    assert.ok(readLight(view, "0,0,0"));
    assert.ok(readLight(view, "3,0,0"));
    assert.equal(readLight(view, "10,0,0"), null);
    for (const { material } of chunkMeshes(view)) {
      assert.ok("emissiveNode" in material && material.emissiveNode);
    }
    const distant = resolveChunk(view, "3,0,0");
    removeGlow(view);
    assert.equal(resolveChunk(view, "3,0,0"), distant);
    assert.equal(readLight(view, "3,0,0"), null);
  });

  it("combines neighbouring chunks again once their light textures are released", () => {
    const view = makeGlowingView();
    placeCube(view, "Ground", { x: 8, y: 0, z: 1 });
    view.rendering.regions = "world";
    view.flush();
    assert.equal(chunkMeshes(view).filter(({ visible }) => visible).length, 4);
    removeGlow(view);
    view.flush();
    assert.equal(chunkMeshes(view).filter(({ visible }) => visible).length, 2);
  });

  it("relights when a material group gains a light level", () => {
    const view = makeGlowingView(0);
    assert.equal(readLight(view, "0,0,0"), null);
    view.document.defineMaterialGroup({ id: "glow", lightLevel: 9 });
    view.flush();
    assert.ok(readLight(view, "0,0,0"));
  });

  it("relights with a new falloff and keeps the strength the caller set", () => {
    const view = makeGlowingView();
    const wide = readLight(view, "0,0,0");
    view.lighting.blockLight = 2;
    view.lighting.blockLightFalloff = "focused";
    view.tick(0);
    assert.equal(view.lighting.blockLightFalloff, "focused");
    assert.equal(view.lighting.blockLight, 2);
    assert.notDeepEqual(readLight(view, "0,0,0"), wide);
  });

  it("leaves the light untouched while the strength is 0", () => {
    const view = makeGlowingView();
    view.lighting.blockLight = 0;
    removeGlow(view);
    assert.ok(readLight(view, "3,0,0"));
    view.lighting.blockLight = 1;
    view.tick(0);
    assert.equal(readLight(view, "3,0,0"), null);
  });

  it("keeps the strength and the shadow fill non-negative", () => {
    const { lighting } = makeView({ lighting: { blockLight: 2, shadowFill: 1.5 } });
    assert.deepEqual([lighting.blockLight, lighting.shadowFill], [2, 1.5]);
    lighting.blockLight = -1;
    lighting.shadowFill = -1;
    assert.deepEqual([lighting.blockLight, lighting.shadowFill], [0, 0]);
  });
});

describe("VoxelView - shadows", () => {
  function assertShadows(
    view: VoxelView,
    cast: boolean,
    receive: boolean
  ): void {
    const meshes = chunkMeshes(view);
    assert.ok(meshes.length > 0);
    for (const { castShadow, receiveShadow } of [view.lighting, ...meshes]) {
      assert.deepEqual([castShadow, receiveShadow], [cast, receive]);
    }
  }

  it("applies the flags to the meshes built before and after an assignment", () => {
    for (const lighting of [undefined, { castShadow: true, receiveShadow: true }]) {
      const view = makeView({ lighting });
      const initial = lighting !== undefined;
      placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
      view.tick(0);
      assertShadows(view, initial, initial);
      view.lighting.castShadow = !initial;
      assertShadows(view, !initial, initial);
      view.lighting.receiveShadow = !initial;
      placeCube(view, "Ground", { x: 40, y: 0, z: 0 });
      view.tick(0);
      assertShadows(view, !initial, !initial);
    }
  });
});
