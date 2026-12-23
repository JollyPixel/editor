// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { IslandMap } from "#src/normal/IslandMap.ts";
import type { IslandFace } from "#src/normal/types.ts";
import { UVRegion } from "#src/uv/region/UVRegion.ts";

function face(
  regionId: string,
  x: number,
  width = 2,
  height = 2
): IslandFace {
  return {
    regionId,
    geometry: { x, y: 0, width, height }
  };
}

function islandRows(
  map: IslandMap
): string[] {
  return Array.from({ length: map.size.y }, (_, y) => map.indices
    .subarray(y * map.size.x, (y + 1) * map.size.x)
    .join(""));
}

describe("IslandMap", () => {
  test("a texture without faces is one remainder island", () => {
    const { islands, remainder } = IslandMap.fromFaces({ x: 3, y: 2 }, []);

    assert.deepEqual(islands, [{
      index: 0,
      regionIds: new Set(),
      bounds: { x: 0, y: 0, width: 3, height: 2 },
      pixelCount: 6,
      isRect: false,
      isRemainder: true
    }]);
    assert.equal(remainder, islands[0]);
  });

  test("merges the faces whose pixels overlap, not those that only touch", () => {
    for (const [faces, rows, isRect] of [
      [[face("a", 0), face("b", 2)], ["00112", "00112"], true],
      [[face("a", 0), face("b", 1), face("c", 3)], ["00011", "00011"], false],
      [[face("a", 0), face("b", 3), face("c", 1, 3)], ["00000", "00000"], false],
      [[face("side", 0, 5), face("top", 0, 5)], ["00000", "00000"], true],
      [[face("a", 0, 5), face("b", 0, 5, 1)], ["00000", "00000"], false]
    ] as const) {
      const map = IslandMap.fromFaces({ x: 5, y: 2 }, faces);

      assert.deepEqual(islandRows(map), rows);
      assert.equal(map.islands[0].isRect, isRect, rows[0]);
      assert.equal(map.remainder?.index ?? null, rows[0].endsWith("2") ? 2 : null);
    }
  });

  test("a triangle face covers the pixels whose center it contains", () => {
    const map = IslandMap.fromFaces({ x: 2, y: 2 }, [{
      regionId: "ramp",
      geometry: {
        shape: "triangle",
        rect: { x: 0, y: 0, width: 2, height: 2 },
        corner: "bottom-left"
      }
    }]);

    assert.deepEqual(islandRows(map), ["01", "00"]);
    assert.equal(map.islands[0].isRect, false);
  });

  test("fromRegions uses the active slots of every region", () => {
    const net = UVRegion.from({
      id: "net",
      color: "#fff",
      state: "unfolded",
      faces: {
        front: { x: 0, y: 0, width: 1, height: 1 },
        back: { x: 1, y: 0, width: 1, height: 1 },
        side: { x: 2, y: 0, width: 1, height: 1 }
      },
      activeFaces: ["front", "side"]
    });
    const cap = UVRegion.from({
      id: "cap",
      color: "#fff",
      state: "stacked",
      rect: { x: 4, y: 0, width: 1, height: 1 }
    });

    const map = IslandMap.fromRegions({ x: 5, y: 1 }, [net, cap]);

    assert.deepEqual(islandRows(map), ["03132"]);
    assert.deepEqual(
      map.islands.map((island) => [...island.regionIds]),
      [["net"], ["net"], ["cap"], []]
    );
    assert.deepEqual(map.islandsInRegion("net"), map.islands.slice(0, 2));
  });

  test("finds the islands at a pixel and within a rect, in index order", () => {
    const map = IslandMap.fromFaces({ x: 5, y: 2 }, [face("b", 2), face("a", 0)]);

    assert.deepEqual(
      map.islandsWithin({ x: 1, y: 0, width: 2, height: 1 }),
      map.islands.slice(0, 2)
    );
    assert.equal(map.islandAt(4, 1), map.remainder);
    assert.equal(map.islandAt(2, 1), map.islands[0]);
    for (const [x, y] of [[5, 0], [0, 2], [-1, 1], [0, -1]]) {
      assert.equal(map.islandAt(x, y), null);
    }
  });
});
