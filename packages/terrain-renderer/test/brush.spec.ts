// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BrushDisc,
  BrushShape,
  ChunkCoord,
  Falloff,
  FALLOFF_CURVES,
  FlattenRelief,
  HEIGHT_RANGE,
  HeightStamp,
  HoleStamp,
  PaintStamp,
  RaiseRelief,
  Ramp,
  SmoothRelief,
  SPLAT_CHANNELS,
  SPLAT_TEXEL_COUNT,
  SplatTexels,
  Terrain,
  TerraceRelief,
  type BrushShapeOptions,
  type Relief,
  type TileCoord
} from "#src/index.ts";
import {
  assertClose,
  buildHeights,
  buildTerrain,
  chunkAt,
  retier
} from "./helpers/terrain.ts";

type Brush = Partial<BrushShapeOptions> & { x: number; z: number; };

function disc(
  { x, z, ...options }: Brush
): BrushDisc {
  return new BrushDisc({ x, z }, new BrushShape({
    radius: 4,
    strength: 1,
    falloff: "constant",
    ...options
  }));
}

function tileKeys(
  patches: readonly { tile: TileCoord; }[]
): string[] {
  return patches.map(({ tile }) => `${tile.key}@${tile.tier}`).sort();
}

function stampHeights(
  terrain: Terrain,
  stamp: HeightStamp
): string[] {
  const patches = stamp.patches(terrain);
  for (const { tile, heights } of patches) {
    terrain.writeTile(tile, heights);
  }

  return tileKeys(patches);
}

function stampHoles(
  terrain: Terrain,
  stamp: HoleStamp
): string[] {
  const patches = stamp.patches(terrain);
  for (const { tile, holes } of patches) {
    terrain.writeHoleTile(tile, holes);
  }

  return tileKeys(patches);
}

function listHoles(
  terrain: Terrain
): string[] {
  const found: string[] = [];
  for (const { coord, holes } of terrain.chunks()) {
    for (let quad = 0; quad < holes.quads ** 2; quad++) {
      const [x, z] = [quad % holes.quads, Math.floor(quad / holes.quads)];
      if (holes.isHole(x, z)) {
        found.push(`${coord.key}:${x},${z}`);
      }
    }
  }

  return found;
}

describe("Falloff", () => {
  test("every curve is full at the centre, never rises outward and is zero past the radius", () => {
    for (const curve of FALLOFF_CURVES) {
      const falloff = new Falloff(curve);
      assert.deepEqual([falloff.weight(0), falloff.weight(1.01)], [1, 0], curve);
      for (let distance = 0.05; distance <= 1; distance += 0.05) {
        assert.ok(falloff.weight(distance) <= falloff.weight(distance - 0.05), curve);
      }
    }
    assert.deepEqual([new Falloff("constant").weight(1), new Falloff("linear").weight(1)], [1, 0]);
  });

  test("the inner ring sits where the weight drops to a half", () => {
    assert.equal(new Falloff("constant").halfDistance, null);
    assertClose(new Falloff("linear").halfDistance, 0.5);
    for (const curve of FALLOFF_CURVES.filter((name) => name !== "constant")) {
      const falloff = new Falloff(curve);
      assertClose(falloff.weight(falloff.halfDistance ?? 0), 0.5, 1e-5, curve);
    }
  });
});

describe("HeightStamp", () => {
  const cases: [string, Terrain, Brush, Relief, [x: number, z: number, height: number][]][] = [
    [
      "raise lifts the centre fully and fades to the radius",
      buildTerrain([0, 0, 0]),
      { x: 40, z: 40, strength: 0.5, falloff: "linear" },
      new RaiseRelief(2),
      [[40, 40, 1], [42, 40, 0.5], [44, 40, 0], [38, 38, Math.fround(1 - Math.hypot(2, 2) / 4)]]
    ],
    [
      "lowering stops at the height range",
      buildTerrain([0, 0, HEIGHT_RANGE.min + 1]),
      { x: 8, z: 8 },
      new RaiseRelief(-5),
      [[8, 8, HEIGHT_RANGE.min]]
    ],
    [
      "flatten moves samples toward the target by their weight",
      buildTerrain([0, 0, 10]),
      { x: 20, z: 20, falloff: "linear" },
      new FlattenRelief(2),
      [[20, 20, 2], [22, 20, 6], [24, 20, 10]]
    ],
    [
      "a full terrace moves each sample onto its step",
      buildTerrain([0, 0, (x) => x * 0.25]),
      { x: 8, z: 8, radius: 6 },
      new TerraceRelief(2, 1),
      [[3, 8, 0], [5, 8, 2], [6, 8, 2], [10, 8, 2], [11, 8, 2], [13, 8, 4]]
    ],
    [
      "smooth pulls a spike toward its neighbours",
      buildTerrain([0, 0, (x, z) => (x === 20 && z === 20 ? 16 : 0)]),
      { x: 20, z: 20, radius: 2, falloff: "smooth" },
      new SmoothRelief(),
      [[20, 20, 4], [21, 20, 1]]
    ],
    [
      "smooth reads the neighbour chunk across the edge, from heights before the stamp",
      buildTerrain([0, 0, 0], [1, 0, 16]),
      { x: 63.5, z: 10, radius: 1, falloff: "smooth" },
      new SmoothRelief(),
      [[63, 10, 2], [64, 10, 14]]
    ]
  ];
  for (const [name, terrain, brush, relief, samples] of cases) {
    test(name, () => {
      stampHeights(terrain, new HeightStamp(disc(brush), relief));

      assert.deepEqual(samples.map(([x, z]) => [x, z, terrain.sampleAt(x, z)]), samples);
    });
  }

  test("returns only the tiles it changed, over the loaded chunks it reaches", () => {
    const terrain = buildTerrain([0, 0, 0], [1, 0, 0]);
    const raise = new HeightStamp(disc({ x: 64, z: 0, radius: 6 }), new RaiseRelief(3));

    assert.deepEqual(stampHeights(terrain, raise), ["0,0:3@1", "1,0:0@1"]);
    assert.deepEqual([57, 58, 70, 71].map((x) => terrain.sampleAt(x, 0)), [0, 3, 3, 0]);
    const smooth = new HeightStamp(disc({ x: 20, z: 40, radius: 8 }), new SmoothRelief());
    assert.deepEqual(stampHeights(terrain, smooth), []);
  });

  test("a stamp on a x2 chunk works on its own grid, and on the x1 chunk beside it only within reach", () => {
    const terrain = buildTerrain([0, 0, 0], [1, 0, 0]);
    const fine = retier(terrain, new ChunkCoord(1, 0), 2);
    const raise = new HeightStamp(disc({ x: 64, z: 0, radius: 0.75 }), new RaiseRelief(2));

    assert.deepEqual(stampHeights(terrain, raise), ["1,0:0@2"]);
    assert.deepEqual([fine.sample(1, 1), fine.sample(2, 0), terrain.sampleAt(63, 0)], [2, 0, 0]);

    const heights = buildHeights((x, z) => (z === 10 && (x === 10 || x === 11) ? 8 : 0), 128);
    const chunk = terrain.changeTier(new ChunkCoord(0, 0), heights);
    stampHeights(terrain, new HeightStamp(disc({ x: 5, z: 5, radius: 0.1 }), new SmoothRelief()));
    assert.equal(chunk.sample(10, 10), 3);
  });

  test("terrace steps blend from soft slopes to flat ledges, below zero as above", () => {
    const soft = new TerraceRelief(2, 0);
    const flat = new TerraceRelief(2, 1);

    assert.deepEqual([0.5, 1, 1.5].map((height) => height + soft.delta({ height })), [0.3125, 1, 1.6875]);
    assert.deepEqual([0.5, 1.5, -0.5, -1.5].map((height) => height + flat.delta({ height })), [0, 2, 0, -2]);
  });

  test("a ramp slopes the ground between its ends, along its width and no further", () => {
    const terrain = buildTerrain([0, 0, 0]);
    const from = { x: 10, z: 20, height: 0 };
    const shape = new BrushShape({ radius: 3, strength: 1, falloff: "constant" });
    const ramp = new Ramp(from, { x: 30, z: 20, height: 10 }, shape);
    stampHeights(terrain, new HeightStamp(ramp, ramp));

    assert.deepEqual([10, 20, 30, 33, 34].map((x) => terrain.sampleAt(x, 20)), [0, 5, 10, 10, 0]);
    assert.deepEqual([23, 24].map((z) => terrain.sampleAt(20, z)), [5, 0]);
    assert.equal(new Ramp(from, { ...from, height: 9 }, shape).delta({ x: 10, z: 20, height: 4 }), -4);
  });
});

describe("HoleStamp", () => {
  test("cuts the quads whose centre lies inside the radius, across chunks, and fill clears them", () => {
    const terrain = buildTerrain([0, 0], [1, 0]);
    const centre = { x: 64, z: 0 };
    const cut = new HoleStamp(centre, 1.2, "cut");

    assert.deepEqual(stampHoles(terrain, cut), ["0,0:3@1", "1,0:0@1"]);
    assert.deepEqual(listHoles(terrain), ["0,0:63,0", "1,0:0,0"]);
    assert.deepEqual(stampHoles(terrain, cut), []);
    stampHoles(terrain, new HoleStamp(centre, 1.2, "fill"));
    assert.deepEqual(listHoles(terrain), []);
  });

  test("on a x4 chunk a stamp cuts the quads of its own grid", () => {
    const terrain = buildTerrain([0, 0]);
    retier(terrain, new ChunkCoord(0, 0), 4);
    stampHoles(terrain, new HoleStamp({ x: 10.125, z: 10.125 }, 0.1, "cut"));

    assert.deepEqual(listHoles(terrain), ["0,0:40,40"]);
    assert.equal(chunkAt(terrain).holeAt(10, 10), true);
  });
});

describe("PaintStamp", () => {
  test("paints more at its centre than near its edge, over each loaded chunk's current splat", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0), { splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, 3) });
    terrain.addChunk(new ChunkCoord(1, 0));
    retier(terrain, new ChunkCoord(1, 0), 2);
    const brush = disc({ x: 63, z: 4, strength: 0.5, falloff: "linear" });
    const patches = new PaintStamp(brush, 6).patches(terrain);

    assert.deepEqual(tileKeys(patches), ["0,0:3@1", "1,0:0@1"]);
    const { indices, weights } = patches[0].splat;
    const painted = [100, 119, 125, 126].map((x) => weights[(8 * 32 + x % 32) * SPLAT_CHANNELS + 1]);
    assert.deepEqual([indices[0], weights[0], painted[0]], [3, 255, 0]);
    assert.ok(painted[2] > painted[1] && painted[1] > 0, `${painted}`);
    assert.equal(painted[2], painted[3]);
  });
});
