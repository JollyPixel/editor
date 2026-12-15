// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import * as THREE from "three";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import type { TerrainEvents } from "#src/terrain/TerrainEvents.ts";
import {
  TILE_SAMPLE_COUNT,
  TileCoord,
  TILES_PER_CHUNK
} from "#src/terrain/grid/TileCoord.ts";
import { LodRanges } from "#src/view/lod/LodRanges.ts";
import {
  DEFAULT_WALKABLE_SLOPE,
  MAX_WALKABLE_SLOPE,
  NODE_DATA_ATTRIBUTE,
  NODE_MORPH_ATTRIBUTE
} from "#src/view/shading/terrainNodes.ts";
import { NODE_RESOLUTION } from "#src/view/mesh/NodeBatch.ts";
import { TerrainView } from "#src/view/TerrainView.ts";

type BatchMesh = THREE.Mesh<THREE.InstancedBufferGeometry>;

function camera(
  position: THREE.Vector3Like,
  target: THREE.Vector3Like,
  fov = 60
): THREE.PerspectiveCamera {
  const result = new THREE.PerspectiveCamera(fov, 1, 0.1, 10_000);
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

describe("TerrainView", () => {
  test("every selected node becomes one instance of the full or quarter mesh", () => {
    const view = new TerrainView(stripTerrain(20));
    const selected = view.update(camera({ x: 10, y: 30, z: -40 }, { x: 600, y: 0, z: 32 }));
    const [nodes, quarters] = batches(view);
    const { ranges } = view.selection;

    const full = selected.filter((node) => node.size === ranges.nodeSize(node.level));
    const quarter = selected.filter((node) => node.size === ranges.nodeSize(node.level) / 2);

    assert.ok(quarter.length > 0);
    assert.equal(full.length + quarter.length, selected.length);
    assert.equal(nodes.geometry.instanceCount, full.length);
    assert.equal(nodes.geometry.instanceCount + quarters.geometry.instanceCount, selected.length);
  });

  test("an instance carries its corner, grid spacing, skirt depth, morph band and skirt edges", () => {
    const view = new TerrainView(stripTerrain(20));
    const selected = view.update(camera({ x: 10, y: 30, z: -40 }, { x: 600, y: 0, z: 32 }));
    const [nodes] = batches(view);
    const { ranges } = view.selection;
    const first = selected.find((node) => node.size === ranges.nodeSize(node.level));
    assert.ok(first);
    const spacing = ranges.nodeSize(first.level) / NODE_RESOLUTION;
    const data = nodes.geometry.getAttribute(NODE_DATA_ATTRIBUTE);
    const morph = nodes.geometry.getAttribute(NODE_MORPH_ATTRIBUTE);

    assert.deepEqual(
      [data.getX(0), data.getY(0), data.getZ(0), data.getW(0)],
      [first.x, first.z, spacing, spacing]
    );
    assert.deepEqual(
      [morph.getX(0), morph.getY(0), morph.getZ(0)],
      [ranges.morphStart(first.level), ranges.morphEnd(first.level), first.skirts].map(Math.fround)
    );
  });

  test("tiles raised after a frame refine the nodes over them on the next frame", () => {
    const terrain = stripTerrain(4);
    const changes = new Emitter<TerrainEvents>();
    const view = new TerrainView(terrain, { changes });
    const eye = camera({ x: 150, y: 601, z: 30 }, { x: 150, y: 0, z: 31 });
    view.update(eye);

    const chunk = new ChunkCoord(2, 0);
    const tiles = Array.from(
      { length: TILES_PER_CHUNK ** 2 },
      (_, index) => TileCoord.fromIndex(chunk, index)
    );
    for (const tile of tiles) {
      terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(600));
    }
    changes.emit("tilesChanged", "heights", tiles);
    const under = view.update(eye).filter((node) => node.x <= 150 && node.x + node.size > 150);

    assert.deepEqual(under.map(({ level }) => level), [0]);
  });

  test("nodes behind the camera are culled", () => {
    const view = new TerrainView(stripTerrain(20));
    const selected = view.update(camera({ x: 640, y: 30, z: 32 }, { x: 1280, y: 0, z: 32 }));

    assert.ok(selected.length > 0);
    assert.ok(selected.every((node) => node.x + node.size > 600));
  });

  test("a moved, turned and scaled terrain selects what the same view of it at the origin selects", () => {
    const eye = { x: 10, y: 30, z: -40 };
    const target = { x: 600, y: 0, z: 32 };
    const expected = new TerrainView(stripTerrain(20)).update(camera(eye, target));

    const view = new TerrainView(stripTerrain(20));
    const placement = new THREE.Group();
    placement.position.set(500, 20, -300);
    placement.rotation.y = 1;
    placement.scale.setScalar(2);
    placement.add(view.root);
    placement.updateMatrixWorld();
    const placed = camera(
      new THREE.Vector3().copy(eye).applyMatrix4(placement.matrixWorld),
      new THREE.Vector3().copy(target).applyMatrix4(placement.matrixWorld)
    );
    const selected = view.update(placed);

    assert.ok(selected.length > 0);
    assert.deepEqual(selected, expected);
    assert.ok(view.eye.distanceTo(eye) < 1e-3);
  });

  test("a terrain casting shadows keeps the nodes behind the camera", () => {
    const view = new TerrainView(stripTerrain(20), { castShadow: true });
    const selected = view.update(camera({ x: 640, y: 30, z: 32 }, { x: 1280, y: 0, z: 32 }));

    assert.ok(selected.some((node) => node.x + node.size < 600));
    assert.ok(batches(view).every((mesh) => mesh.castShadow));
  });

  test("without a camera every node is drawn, finest around the middle", () => {
    const view = new TerrainView(stripTerrain(20));
    const selected = view.update(null);
    const area = selected.reduce((sum, { size }) => sum + size ** 2, 0);
    const middle = selected.filter(({ x, size }) => x <= 640 && x + size > 640);

    assert.deepEqual(view.eye.toArray(), [640, 0, 32]);
    assert.ok(area >= 1280 * 64);
    assert.ok(middle.every(({ level }) => level === 0));
  });

  test("the bounds cover every known chunk and follow edits", () => {
    const terrain = stripTerrain(2);
    const changes = new Emitter<TerrainEvents>();
    const view = new TerrainView(terrain, { changes });
    const placement = new THREE.Group();
    placement.position.set(100, 0, 0);
    placement.add(view.root);
    const tile = new TileCoord(new ChunkCoord(0, 0), 0, 0);
    terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(12));
    changes.emit("tilesChanged", "heights", [tile]);
    view.update(null);
    const box = new THREE.Box3().expandByObject(placement);

    assert.deepEqual(box.min.toArray(), [100, 0, 0]);
    assert.deepEqual(box.max.toArray(), [228, 12, 64]);
  });

  test("a raycaster hits the surface once, in world space", () => {
    const view = new TerrainView(stripTerrain(2));
    const placement = new THREE.Group();
    placement.position.set(0, 5, 0);
    placement.scale.setScalar(2);
    placement.add(view.root);
    placement.updateMatrixWorld();
    const down = new THREE.Vector3(0, -1, 0);
    const raycaster = new THREE.Raycaster(new THREE.Vector3(50, 25, 50), down);
    const hits = raycaster.intersectObject(placement);

    assert.equal(hits.length, 1);
    assert.equal(hits[0].distance, 20);
    assert.deepEqual(hits[0].point.toArray(), [50, 5, 50]);
    raycaster.far = 10;
    assert.deepEqual(raycaster.intersectObject(placement), []);
  });

  test("more nodes than the initial capacity still all get an instance", () => {
    const terrain = new Terrain();
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        terrain.addChunk(new ChunkCoord(x, z));
      }
    }
    const view = new TerrainView(terrain, { ranges: new LodRanges({ leafRange: 300 }) });
    const selected = view.update(camera({ x: 512, y: 300, z: 512 }, { x: 512, y: 0, z: 512.1 }, 170));
    const [nodes, quarters] = batches(view);

    assert.ok(selected.length > 64);
    assert.equal(nodes.geometry.instanceCount + quarters.geometry.instanceCount, selected.length);
  });

  test("the walkable slope starts at its default, stays within its bounds and redraws on change", () => {
    let frames = 0;
    const view = new TerrainView(stripTerrain(1), { requestFrame: () => frames++ });
    frames = 0;
    const slopes = [DEFAULT_WALKABLE_SLOPE];
    for (const degrees of [30, -10, 120, Number.NaN]) {
      view.walkableSlope = degrees;
      slopes.push(view.walkableSlope);
    }

    assert.deepEqual(slopes, [DEFAULT_WALKABLE_SLOPE, 30, 0, MAX_WALKABLE_SLOPE, DEFAULT_WALKABLE_SLOPE]);
    assert.equal(frames, 4);
  });
});
