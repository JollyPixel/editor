// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { mulberry32 } from "@jolly-pixel/bench";

// Import Internal Dependencies
import { IslandMap } from "#src/normal/IslandMap.ts";
import type {
  IslandFace,
  NormalMapInput,
  NormalMapSettings
} from "#src/normal/types.ts";
import { NormalMapConfig } from "#src/normal/NormalMapConfig.ts";
import { NormalMapGenerator } from "#src/normal/NormalMapGenerator.ts";

// CONSTANTS
const kFlat = [128, 128, 255, 255];
const kTransparent = -1;

function input(
  rows: number[][],
  settings: Partial<NormalMapSettings> = {},
  faces: IslandFace[] = []
): NormalMapInput {
  const size = { x: rows[0].length, y: rows.length };

  return {
    size,
    pixels: Uint8ClampedArray.from(rows.flat().flatMap(
      (grey) => (grey === kTransparent ? [0, 0, 0, 0] : [grey, grey, grey, 255])
    )),
    islands: IslandMap.fromFaces(size, faces),
    config: NormalMapConfig.create({ border: "clamp", ...settings })
  };
}

function normals(
  source: NormalMapInput
): number[][] {
  const output = NormalMapGenerator.generate(source);

  return Array.from(
    { length: output.length / 4 },
    (_, index) => [...output.subarray(index * 4, (index * 4) + 4)]
  );
}

function face(
  regionId: string,
  x: number,
  width: number,
  height = 1
): IslandFace {
  return {
    regionId,
    geometry: { x, y: 0, width, height }
  };
}

describe("NormalMapGenerator", () => {
  test("a uniform texture, or any texture without a config, is flat", () => {
    const flat = Array.from({ length: 6 }, () => kFlat);

    assert.deepEqual(normals(input([[90, 90, 90], [90, 90, 90]])), flat);
    assert.deepEqual(
      normals({ ...input([[0, 255, 0, 255, 0, 255]]), config: null }),
      flat
    );
  });

  test("tilts the normal against the slope, with green pointing up", () => {
    for (const [rows, settings, expected] of [
      [[[0, 128, 255]], {}, [13, 128, 185, 255]],
      [[[0], [128], [255]], {}, [128, 242, 185, 255]],
      [[[0, 128, 255]], { invert: true }, [242, 128, 185, 255]],
      [[[0, 128, 255]], { levels: 3 }, [0, 128, 128, 255]]
    ] as const) {
      const [, middle] = normals(input(rows.map((row) => [...row]), settings));

      assert.deepEqual(middle, expected);
    }
  });

  test("weighs the luminance of each channel", () => {
    const [red, green, blue] = [[255, 0, 0], [0, 255, 0], [0, 0, 255]].map((color) => {
      const [first] = normals({
        ...input([[0, 0]]),
        pixels: Uint8ClampedArray.of(0, 0, 0, 255, ...color, 255)
      });

      return first[0];
    });

    assert.ok(green < red && red < blue && blue < 128);
  });

  test("transparent pixels encode flat, with a rim weighted by edgeIntensity", () => {
    const row = [255, 255, kTransparent];
    const [, rim, transparent] = normals(input([row]));
    const [, softened] = normals(input([row], { edgeIntensity: 0 }));

    assert.deepEqual(transparent, kFlat);
    assert.ok(rim[0] > 128);
    assert.deepEqual(softened, kFlat);
  });

  describe("border", () => {
    test("wrap reads the opposite edge, only on a single rect island", () => {
      const tile = [face("tile", 0, 3)];

      for (const [border, faces, wrapped] of [
        ["wrap", tile, true],
        ["clamp", tile, false],
        ["wrap", [], false]
      ] as const) {
        const [first, , last] = normals(
          input([[0, 255, 255]], { border }, [...faces])
        );

        assert.equal(last[0] > 128, wrapped);
        assert.equal(first[0] === 128, wrapped);
      }
    });

    test("bevel rounds every edge of the island outward", () => {
      const rows = Array.from({ length: 5 }, () => [9, 9, 9, 9, 9]);
      const output = normals(input(
        rows,
        { border: "bevel", height: "flat" },
        [face("tile", 0, 5, 5)]
      ));

      assert.deepEqual(output[12], kFlat);
      assert.ok(output[10][0] < 128);
      assert.ok(output[14][0] > 128);
      assert.ok(output[2][1] > 128);
      assert.ok(output[22][1] < 128);
    });
  });

  test("regions gives every same-color area its own pillow", () => {
    const rows = Array.from({ length: 3 }, () => [40, 40, 40, 200, 200, 200]);
    const output = normals(input(rows, { height: "regions" }));

    assert.deepEqual(output[7], kFlat);
    assert.ok(output[8][0] > 128);
    assert.ok(output[9][0] < 128);
  });

  test("islands never sample across their edge", () => {
    const output = normals(
      input([[255, 255, 0, 0]], {}, [face("a", 0, 2), face("b", 2, 2)])
    );

    assert.deepEqual(output, [kFlat, kFlat, kFlat, kFlat]);
  });

  test("an off zone flattens its island and keeps the others", () => {
    const base = input([[0, 255, 0, 255]], {}, [face("glass", 0, 2)]);
    const output = normals({
      ...base,
      config: base.config?.withZone({ regionId: "glass", settings: "off" }) ?? null
    });

    assert.deepEqual(output.slice(0, 2), [kFlat, kFlat]);
    assert.notDeepEqual(output[2], kFlat);
  });

  test("rewriting the dirty area matches a full generation", () => {
    const random = mulberry32(7);
    const rows = Array.from(
      { length: 8 },
      () => Array.from({ length: 8 }, () => Math.floor(random() * 256))
    );
    const faces = [
      face("a", 0, 4, 4),
      {
        regionId: "b",
        geometry: { x: 4, y: 4, width: 4, height: 4 }
      }
    ];
    const dirty = [[3, 0], [5, 5]];

    for (const settings of [
      { border: "wrap" },
      { border: "bevel" },
      { height: "regions" }
    ] as const) {
      const output = NormalMapGenerator.generate(input(rows, settings, faces));
      for (const [x, y] of dirty) {
        rows[y][x] = 255 - rows[y][x];
      }
      const after = input(rows, settings, faces);
      const generator = new NormalMapGenerator();
      for (const [x, y] of dirty) {
        const area = { x: x - 1, y: y - 1, width: 3, height: 3 };
        for (const island of after.islands.islandsWithin(area)) {
          generator.writeIsland(after, output, island, area);
        }
      }

      assert.deepEqual(output, NormalMapGenerator.generate(after));
    }
  });
});
