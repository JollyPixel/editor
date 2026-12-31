// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  ChunkCoord,
  DEFAULT_WALKABLE_SLOPE,
  LodRanges,
  MAX_WALKABLE_SLOPE,
  TILE_SAMPLE_COUNT,
  TileCoord,
  type SelectedNode,
  type TerrainView
} from "#src/index.ts";
import { NODE_RESOLUTION } from "#src/view/lod/LodRanges.ts";
import {
  NODE_DATA_ATTRIBUTE,
  NODE_FADE_ATTRIBUTE,
  NODE_MORPH_CORNERS_ATTRIBUTE,
  NODE_MORPH_EDGES_ATTRIBUTE,
  NODE_SEAM_CORNERS_ATTRIBUTE,
  NODE_SEAM_EDGES_ATTRIBUTE
} from "#src/view/shading/terrainNodes.ts";
import {
  NO_MORPH,
  SEAM_NONE
} from "#src/view/shading/vertexSurface.ts";
import {
  stripTerrain,
  buildTerrain,
  type ChunkSpec
} from "../helpers/terrain.ts";
import {
  camera,
  mockClock,
  rows,
  viewSetup
} from "../helpers/view.ts";

// CONSTANTS
const kInstanceAttributes: Record<string, (node: SelectedNode) => number[]> = {
  [NODE_FADE_ATTRIBUTE]: () => [1, 1],
  [NODE_SEAM_EDGES_ATTRIBUTE]: ({ seams }) => seams.edges.map((lod) => lod ?? SEAM_NONE),
  [NODE_SEAM_CORNERS_ATTRIBUTE]: ({ seams }) => seams.corners.map((lod) => lod ?? SEAM_NONE),
  [NODE_MORPH_EDGES_ATTRIBUTE]: ({ seams }) => seams.edgeMorphEnds.map(encodeMorph),
  [NODE_MORPH_CORNERS_ATTRIBUTE]: ({ seams }) => seams.cornerMorphEnds.map(encodeMorph)
};

function encodeMorph(
  morphEnd: number
): number {
  return morphEnd === Infinity ? NO_MORPH : morphEnd;
}

function placedIn(
  view: TerrainView,
  { x, y, z }: THREE.Vector3Like,
  scale = 1
): THREE.Group {
  const placement = new THREE.Group();
  placement.position.set(x, y, z);
  placement.scale.setScalar(scale);
  placement.add(view.root);

  return placement;
}

describe("TerrainView", () => {
  test("every selected node is one instance of the full or quarter mesh, past the capacity too", () => {
    const square = Array.from({ length: 256 }, (_, index): ChunkSpec => [index % 16, index >> 4, 0]);
    const cases = [
      [viewSetup(stripTerrain(20)), camera({ x: 10, y: 30, z: -40 })],
      [
        viewSetup(buildTerrain(...square), { ranges: new LodRanges({ leafRange: 300 }) }),
        camera({ x: 512, y: 300, z: 512 }, { x: 512, y: 0, z: 512.1 }, 170)
      ]
    ] as const;
    for (const [{ view, batches }, eye] of cases) {
      view.focusOn([{ chunks: [{ x: 1, z: 0 }], lodBias: 1, minLevel: 0 }]);
      const selected = view.update(eye);
      const { ranges } = view.selection;
      const quarters = selected.filter(({ size, level }) => size < ranges.nodeSize(level));
      const full = selected.filter((node) => !quarters.includes(node));

      assert.ok(quarters.length > 0);
      for (const [index, nodes] of [full, quarters].entries()) {
        for (const [name, encode] of Object.entries(kInstanceAttributes)) {
          assert.deepEqual(rows(batches[index], name), nodes.map(encode), name);
        }
        assert.deepEqual(
          rows(batches[index], NODE_DATA_ATTRIBUTE),
          nodes.map((node) => [
            node.x,
            node.z,
            ranges.nodeSize(node.level) / NODE_RESOLUTION,
            encodeMorph(node.morphEnd)
          ])
        );
      }
    }
  });

  test("raised tiles stretch the bounds and refine the nodes over them on the next frame", () => {
    const { view, terrain, changes } = viewSetup(stripTerrain(4));
    const placement = placedIn(view, { x: 100, y: 0, z: 0 });
    const eye = camera({ x: 250, y: 601, z: 30 }, { x: 250, y: 0, z: 31 });
    view.update(eye);

    const tiles = [...TileCoord.all(new ChunkCoord(2, 0))];
    for (const tile of tiles) {
      terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(600));
    }
    changes.emit("tilesChanged", "heights", tiles);
    const under = view.update(eye).filter((node) => node.x <= 150 && node.x + node.size > 150);
    const { min, max } = new THREE.Box3().expandByObject(placement);

    assert.deepEqual(under.map(({ level }) => level), [0]);
    assert.deepEqual([min.toArray(), max.toArray()], [[100, 0, 0], [356, 600, 64]]);
  });

  test("nodes behind the camera are culled, unless they cast shadows", () => {
    const eye = camera({ x: 640, y: 30, z: 32 }, { x: 1280, y: 0, z: 32 });
    const lit = viewSetup(stripTerrain(20)).view.update(eye);
    const { view, batches } = viewSetup(stripTerrain(20), { castShadow: true });
    const casting = view.update(eye);

    assert.ok(lit.length > 0 && lit.every((node) => node.x + node.size > 600));
    assert.ok(casting.some((node) => node.x + node.size < 600));
    assert.ok(batches.every((mesh) => mesh.castShadow));
  });

  test("without a camera every node is drawn, finest around the middle", () => {
    const { view } = viewSetup(stripTerrain(20));
    const selected = view.update(null);

    assert.deepEqual(view.eye.toArray(), [640, 0, 32]);
    assert.ok(selected.reduce((sum, { size }) => sum + size ** 2, 0) >= 1280 * 64);
    assert.ok(selected.every(({ x, size, level }) => level === 0 || x > 640 || x + size <= 640));
  });

  test("a moved, turned and scaled terrain selects what the same view of it at the origin selects", () => {
    const eye = new THREE.Vector3(10, 30, -40);
    const target = new THREE.Vector3(600, 0, 32);
    const expected = viewSetup(stripTerrain(20)).view.update(camera(eye, target));
    const { view } = viewSetup(stripTerrain(20));
    const placement = placedIn(view, { x: 500, y: 20, z: -300 }, 2);
    placement.rotation.y = 1;
    placement.updateMatrixWorld();
    const selected = view.update(camera(placement.localToWorld(eye.clone()), placement.localToWorld(target)));

    assert.ok(selected.length > 0);
    assert.deepEqual(selected, expected);
    assert.ok(view.eye.distanceTo(eye) < 1e-3);
  });

  test("a raycaster hits the surface once, in world space", () => {
    const placement = placedIn(viewSetup(stripTerrain(2)).view, { x: 0, y: 5, z: 0 }, 2);
    placement.updateMatrixWorld();
    const raycaster = new THREE.Raycaster(new THREE.Vector3(50, 25, 50), new THREE.Vector3(0, -1, 0));
    const hits = raycaster.intersectObject(placement);

    assert.deepEqual(hits.map(({ distance, point }) => [distance, ...point.toArray()]), [[20, 50, 5, 50]]);
    raycaster.far = 10;
    assert.deepEqual(raycaster.intersectObject(placement), []);
  });

  test("each setting starts at its default, reads back and asks for a frame, both ways", () => {
    const { view, batches, requests } = viewSetup(stripTerrain(1));
    const { material } = view;
    const settings: [keyof TerrainView, initial: unknown, next: unknown, shown?: unknown][] = [
      ["wireframe", false, true],
      ["overlay", "none", "slope"],
      ["revealHoles", false, true],
      ["revealChunks", false, true],
      ["castShadow", false, true],
      ["receiveShadow", false, true],
      ["highlightedMaterial", null, 3],
      ["cliff", null, { slot: 1, angle: 40 }],
      ["materialTextureSize", 1024, 512],
      ["lodRanges", view.lodRanges, new LodRanges({ leafRange: 200 })],
      ["walkableSlope", DEFAULT_WALKABLE_SLOPE, 30],
      ["walkableSlope", DEFAULT_WALKABLE_SLOPE, -10, 0],
      ["walkableSlope", DEFAULT_WALKABLE_SLOPE, 120, MAX_WALKABLE_SLOPE],
      ["walkableSlope", DEFAULT_WALKABLE_SLOPE, NaN, DEFAULT_WALKABLE_SLOPE]
    ];
    for (const [name, initial, next, shown = next] of settings) {
      assert.deepEqual(view[name], initial, name);
      for (const [value, expected] of [[next, shown], [initial, initial]]) {
        requests.frames = 0;
        Reflect.set(view, name, value);
        assert.deepEqual([view[name], requests.frames], [expected, 1], `${name} ${value}`);
      }
    }
    assert.deepEqual([view.material, view.root.children], [material, batches]);
    view.receiveShadow = true;
    assert.ok(batches.every((mesh) => mesh.receiveShadow));
  });

  test("new LoD ranges and points of interest apply to the next frame", () => {
    const { view, requests } = viewSetup(stripTerrain(20));
    const eye = camera({ x: 10, y: 30, z: -40 });
    const initial = view.update(eye).length;
    view.lodRanges = new LodRanges({ leafRange: 200, rangeRatio: 3 });
    const ranged = view.update(eye).length;
    requests.frames = 0;
    view.focusOn([{ chunks: [{ x: 12, z: 0 }], lodBias: 4, minLevel: 0 }]);

    assert.equal(requests.frames, 1);
    assert.ok(initial < ranged && ranged < view.update(eye).length);
  });

  test("a chunk streamed in fades from its overview over half a second, then settles", (t) => {
    const clock = mockClock(t);
    const { view, terrain, changes } = viewSetup(stripTerrain(2));
    const eye = camera({ x: 10, y: 30, z: -40 }, { x: 100, y: 0, z: 32 });
    const [streamed, late] = [new ChunkCoord(2, 0), new ChunkCoord(3, 0)];

    assert.equal(view.chunkFade(new ChunkCoord(0, 0)), 1);
    terrain.addChunk(streamed);
    changes.emit("chunkAdded", streamed);
    for (const [elapsed, fade] of [[0, 0], [250, 0.5], [650, 1]]) {
      clock.now = 1000 + elapsed;
      view.update(eye);
      assert.equal(view.chunkFade(streamed), fade, `after ${elapsed} ms`);
    }

    terrain.addChunk(late);
    changes.emit("chunkAdded", late);
    changes.emit("reset");
    assert.equal(view.chunkFade(late), 1);
  });
});
