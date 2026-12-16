// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import {
  NODE_DATA_ATTRIBUTE,
  NODE_FADE_ATTRIBUTE
} from "#src/view/shading/terrainNodes.ts";
import { TerrainView } from "#src/view/TerrainView.ts";

type BatchMesh = THREE.Mesh<THREE.InstancedBufferGeometry>;

function camera(
  position: THREE.Vector3Like,
  target: THREE.Vector3Like
): THREE.PerspectiveCamera {
  const result = new THREE.PerspectiveCamera(60, 1, 0.1, 10_000);
  result.position.copy(position);
  result.lookAt(target.x, target.y, target.z);

  return result;
}

function stripTerrain(
  length: number
): Terrain {
  const terrain = new Terrain();
  for (let x = 0; x < length; x++) {
    terrain.addChunk(new ChunkCoord(x, 0));
  }

  return terrain;
}

function batches(
  view: TerrainView
): BatchMesh[] {
  return view.root.children as BatchMesh[];
}

function fades(
  batch: BatchMesh
): [number, number][] {
  const fade = batch.geometry.getAttribute(NODE_FADE_ATTRIBUTE);

  return Array.from(
    { length: batch.geometry.instanceCount },
    (_, index) => [fade.getX(index), fade.getY(index)]
  );
}

describe("TerrainView swaps", () => {
  test("a still camera over an unchanged terrain selects and uploads nothing again", (t) => {
    const view = new TerrainView(stripTerrain(20));
    const eye = camera({ x: 10, y: 30, z: -40 }, { x: 600, y: 0, z: 32 });
    const first = view.update(eye);
    const select = t.mock.method(view.selection, "select");
    const [nodes] = batches(view);
    function uploads(): number {
      const data = nodes.geometry.getAttribute(NODE_DATA_ATTRIBUTE);

      return "version" in data ? data.version : -1;
    }
    const before = uploads();

    assert.equal(view.update(eye), first);
    assert.equal(select.mock.callCount(), 0);
    assert.equal(uploads(), before);

    eye.rotation.y += 0.2;
    view.update(eye);
    assert.equal(select.mock.callCount(), 1);
  });

  test("a node that changes level dithers in over the one it replaces, which then goes", (t) => {
    let now = 1000;
    t.mock.method(performance, "now", () => now);
    let frames = 0;
    const view = new TerrainView(stripTerrain(20), { requestFrame: () => frames++ });
    const near = camera({ x: 10, y: 30, z: 32 }, { x: 600, y: 0, z: 32 });
    const leaves = view.update(near).filter((node) => node.level === 0).length;
    const [nodes, quarters] = batches(view);

    frames = 0;
    now += 1000;
    const moved = camera({ x: -400, y: 30, z: 32 }, { x: 600, y: 0, z: 32 });
    const selected = view.update(moved);
    assert.ok(selected.filter((node) => node.level === 0).length < leaves);
    assert.ok(fades(nodes).some(([progress, incoming]) => progress === 0 && incoming === 1));
    assert.ok(fades(nodes).some(([progress, incoming]) => progress === 0 && incoming === 0));
    assert.ok(frames > 0);

    now += 225;
    view.update(moved);
    assert.ok(fades(nodes).some(([progress, incoming]) => progress === 0.5 && incoming === 0));

    now += 300;
    view.update(moved);
    assert.ok(fades(nodes).every(([progress, incoming]) => progress === 1 && incoming === 1));
    assert.equal(nodes.geometry.instanceCount + quarters.geometry.instanceCount, selected.length);
  });

  test("a camera that keeps moving keeps the replaced node drawn under the one fading in", (t) => {
    let now = 1000;
    t.mock.method(performance, "now", () => now);
    const view = new TerrainView(stripTerrain(20));
    view.update(camera({ x: 10, y: 30, z: 32 }, { x: 600, y: 0, z: 32 }));
    const [nodes] = batches(view);

    now += 1000;
    view.update(camera({ x: -400, y: 30, z: 32 }, { x: 600, y: 0, z: 32 }));
    const outgoing = fades(nodes).filter(([, incoming]) => incoming === 0).length;
    assert.ok(outgoing > 0);

    for (const step of [1, 2, 3]) {
      now += 100;
      view.update(camera({ x: -400 - step, y: 30, z: 32 }, { x: 600, y: 0, z: 32 }));
      const fading = fades(nodes);
      const shown = Math.min(
        ...fading.filter(([, incoming]) => incoming === 1).map(([progress]) => progress)
      );
      const behind = fading.filter(([, incoming]) => incoming === 0);
      assert.equal(behind.length, outgoing);
      assert.ok(behind.every(([progress]) => progress <= shown));
    }
  });

  test("a node coming into view while the camera turns appears at once", () => {
    const view = new TerrainView(stripTerrain(20));
    const eye = camera({ x: 640, y: 30, z: 32 }, { x: 1280, y: 0, z: 32 });
    view.update(eye);
    eye.lookAt(0, 0, 32);
    view.update(eye);

    for (const batch of batches(view)) {
      assert.ok(fades(batch).every(([progress, incoming]) => progress === 1 && incoming === 1));
    }
  });
});
