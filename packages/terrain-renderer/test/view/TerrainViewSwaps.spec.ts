// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as THREE from "three";

// Import Internal Dependencies
import { nodeKey } from "#src/view/lod/nodeKey.ts";
import {
  NODE_DATA_ATTRIBUTE,
  NODE_FADE_ATTRIBUTE
} from "#src/view/shading/terrainNodes.ts";
import { stripTerrain } from "../helpers/terrain.ts";
import {
  camera,
  mockClock,
  rows,
  viewSetup
} from "../helpers/view.ts";

function eyeAt(
  x: number
): THREE.PerspectiveCamera {
  return camera({ x, y: 30, z: 32 });
}

describe("nodeKey", () => {
  test("nodes that differ by position, size or level never share a key", () => {
    const keys = [[-4096, -1024], [0, 0], [0, 1], [1, 0]].flatMap(([x, z]) => (
      [16, 32, 1024].flatMap((size) => [0, 1, 5].map((level) => nodeKey(x, z, size, level)))
    ));

    assert.equal(new Set(keys).size, 4 * 3 * 3);
  });
});

describe("TerrainView swaps", () => {
  test("a still camera over an unchanged terrain selects and uploads nothing again", (t) => {
    const { view, batches } = viewSetup(stripTerrain(20));
    const eye = eyeAt(10);
    const first = view.update(eye);
    const select = t.mock.method(view.selection, "select");
    const data = batches[0].geometry.getAttribute(NODE_DATA_ATTRIBUTE) as THREE.BufferAttribute;
    const { version } = data;

    assert.equal(view.update(eye), first);
    assert.deepEqual([select.mock.callCount(), data.version], [0, version]);
    eye.rotation.y += 0.2;
    view.update(eye);
    assert.equal(select.mock.callCount(), 1);
  });

  test("a node that changes level dithers in over the one it replaces, which then goes", (t) => {
    const clock = mockClock(t);
    const { view, batches, requests } = viewSetup(stripTerrain(20));
    function fades(
      shown: number
    ): number[] {
      return rows(batches[0], NODE_FADE_ATTRIBUTE)
        .filter(([, incoming]) => incoming === shown)
        .map(([progress]) => progress);
    }
    view.update(eyeAt(10));

    clock.now = 2000;
    requests.frames = 0;
    view.update(eyeAt(-400));
    const outgoing = fades(0);
    assert.ok(requests.frames > 0 && outgoing.length > 0 && fades(1).includes(0));
    assert.ok(outgoing.every((progress) => progress === 0));

    for (const [elapsed, progress] of [[90, 0.2], [225, 0.5], [360, 0.8]]) {
      clock.now = 2000 + elapsed;
      view.update(eyeAt(-400 - elapsed / 90));
      assert.deepEqual(fades(0), outgoing.map(() => Math.fround(progress)), `after ${elapsed} ms`);
      assert.equal(Math.min(...fades(1)), Math.fround(progress), "a moving camera leaves no gap");
    }

    clock.now = 2525;
    const settled = view.update(eyeAt(-404));
    assert.deepEqual([fades(0), new Set(fades(1))], [[], new Set([1])]);
    assert.equal(batches[0].geometry.instanceCount + batches[1].geometry.instanceCount, settled.length);
    requests.frames = 0;
    view.update(eyeAt(-404));
    assert.equal(requests.frames, 0);
  });

  test("a node coming into view while the camera turns appears at once", () => {
    const { view, batches } = viewSetup(stripTerrain(20));
    const eye = camera({ x: 640, y: 30, z: 32 }, { x: 1280, y: 0, z: 32 });
    view.update(eye);
    eye.lookAt(0, 0, 32);
    view.update(eye);

    for (const batch of batches) {
      assert.ok(rows(batch, NODE_FADE_ATTRIBUTE).flat().every((value) => value === 1));
    }
  });
});
