// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { VoxelView } from "../../../src/view/VoxelView.ts";
import type { VoxelInspectorOptions } from "../../../src/view/inspector/index.ts";
import { voxelMetrics } from "../../../src/view/inspector/voxelMetrics.ts";
import {
  chunkGroup,
  chunkMeshes,
  countFaces,
  fillChunks,
  makeView,
  placeCube
} from "../../helpers/view.ts";

// CONSTANTS
const kEmptyStats = {
  chunks: 0,
  culledChunks: 0,
  meshes: 0,
  voxels: 0,
  hiddenVoxels: 0,
  faces: 0,
  culledFaces: 0,
  vertices: 0,
  triangles: 0,
  facesPerSolidVoxel: 0,
  bytesPerVertex: 0,
  bytes: 0,
  buildTimeMs: 0
};

function makeInspectedView(
  inspector?: VoxelInspectorOptions
): VoxelView {
  const view = makeView({ inspector });
  fillChunks(view, "Ground", 1);
  view.tick(0);

  return view;
}

function overlayMeshes(
  view: VoxelView
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] | null {
  const group = view.root.getObjectByName("VoxelInspector");

  return group === undefined ? null : group.children as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >[];
}

describe("VoxelInspector - statistics", () => {
  it("sums the statistics of the chunks drawn, each once", () => {
    const view = makeView();
    const { mesh } = view.inspector;
    assert.deepEqual(mesh.stats, kEmptyStats);
    fillChunks(view, "Ground", 3);
    view.tick(0);
    view.markAllChunksDirty("test");
    view.tick(0);
    const { buildTimeMs, ...stats } = mesh.stats;
    assert.ok(buildTimeMs > 0);
    assert.deepEqual(stats, {
      chunks: 3,
      culledChunks: 0,
      meshes: 3,
      voxels: 3,
      hiddenVoxels: 0,
      faces: 18,
      culledFaces: 0,
      vertices: 72,
      triangles: 36,
      facesPerSolidVoxel: 6,
      bytesPerVertex: 2,
      bytes: 3 * ((6 * 8) + (2 * 4 * 3 * 4) + (6 * 2))
    });
    view.document.world.removeLayer("Ground");
    view.tick(0);
    assert.deepEqual(mesh.stats, kEmptyStats);
  });

  it("samples live metrics, culled faces as a share of all candidates", () => {
    const inspector = { stats: { ...kEmptyStats } };
    const metrics = new Map(
      voxelMetrics(inspector).map((metric) => [metric.id, metric])
    );
    assert.equal(metrics.size, voxelMetrics(inspector).length);
    assert.equal(metrics.get("culledFaces")?.sample(), 0);
    Object.assign(inspector.stats, { voxels: 9, faces: 3, culledFaces: 1 });
    assert.equal(metrics.get("voxels")?.sample(), 9);
    assert.equal(metrics.get("culledFaces")?.sample(), 25);
  });
});

describe("VoxelInspector - wireframe", () => {
  it("cycles from off to overlay to wireframe", () => {
    const { inspector } = makeInspectedView();
    assert.equal(inspector.mode, "off");
    assert.equal(inspector.enabled, false);
    assert.deepEqual(
      [inspector.nextMode(), inspector.nextMode(), inspector.nextMode()],
      ["overlay", "wireframe", "off"]
    );
    inspector.enabled = true;
    assert.equal(inspector.mode, "overlay");
    inspector.enabled = false;
    assert.equal(inspector.mode, "off");
  });

  it("overlays each chunk with a copy it disposes when the chunk is rebuilt or it is off", () => {
    const view = makeInspectedView();
    const [mesh] = chunkMeshes(view);
    assert.equal(overlayMeshes(view), null);
    view.inspector.mode = "overlay";
    for (const release of [() => {
      view.markAllChunksDirty("test");
      view.tick(0);
    }, () => {
      view.inspector.mode = "off";
    }]) {
      const [overlay, ...others] = overlayMeshes(view) ?? [];
      assert.deepEqual(others, []);
      assert.equal(overlay.name, `${mesh.name}:wireframe`);
      assert.equal(overlay.geometry.getAttribute("position").count, countFaces(mesh) * 4);
      assert.equal(overlay.geometry.getIndex()?.count, countFaces(mesh) * 6);
      assert.deepEqual(overlay.position, mesh.position);
      assert.equal(overlay.material.wireframe, true);
      let disposed = false;
      overlay.geometry.addEventListener("dispose", () => {
        disposed = true;
      });
      release();
      assert.equal(disposed, true);
    }
    assert.equal(overlayMeshes(view), null);
  });

  it("hides the textured meshes, new ones too, in wireframe mode only", () => {
    const view = makeInspectedView();
    view.inspector.mode = "wireframe";
    placeCube(view, "Ground", { x: 0, y: 8, z: 0 });
    view.tick(0);
    assert.equal(overlayMeshes(view)?.length, 2);
    assert.equal(chunkGroup(view).visible, false);
    assert.ok(chunkMeshes(view).every(({ visible }) => visible));
    view.inspector.mode = "overlay";
    assert.equal(chunkGroup(view).visible, true);
  });

  it("starts with the options of the view and leaves with it", () => {
    const view = makeInspectedView({ mode: "overlay", color: 0xFF0000, opacity: 1 });
    assert.equal(view.inspector.enabled, true);
    const [{ material }] = overlayMeshes(view) ?? [];
    assert.equal(material.transparent, false);
    assert.equal(material.color.getHex(), 0xFF0000);
    view.dispose();
    assert.equal(overlayMeshes(view), null);
    assert.equal(view.inspector.mesh.stats.chunks, 0);
  });
});
