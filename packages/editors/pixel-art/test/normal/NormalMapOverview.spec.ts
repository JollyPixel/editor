// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  IslandMap,
  NormalMapConfig,
  UVMap,
  type NormalMapSettings,
  type NormalMapZone
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { NormalMapOverview } from "#src/normal/NormalMapOverview.ts";

// CONSTANTS
const kSize = {
  x: 16,
  y: 8
};
const kMerged = {
  brick: 0,
  glass: 2
};

function createOverview(
  settings: Record<string, NormalMapZone["settings"]>,
  faces: Record<string, number>,
  defaults: Partial<NormalMapSettings> = {}
): NormalMapOverview {
  const uv = new UVMap({ getCanvasSize: () => kSize });
  for (const id of ["brick", "glass", "moss"]) {
    uv.create({
      id,
      name: id.toUpperCase(),
      width: 4,
      height: 4
    });
  }
  let config = NormalMapConfig.create(defaults);
  for (const [regionId, zone] of Object.entries(settings)) {
    config = config.withZone({ regionId, settings: zone });
  }
  const islands = Object.entries(faces).map(([regionId, x]) => {
    return {
      regionId,
      geometry: { x, y: 0, width: 4, height: 4 }
    };
  });

  return new NormalMapOverview(
    config,
    [...uv.regions],
    IslandMap.fromFaces(kSize, islands)
  );
}

describe("NormalMapOverview", () => {
  test("lists zones in order with their region name, or their id when the region is missing", () => {
    const overview = createOverview(
      { glass: "off", brick: { strength: 4 }, gone: "off" },
      { brick: 0, glass: 8 }
    );

    assert.deepEqual(
      overview.zones.map((row) => [row.zone.regionId, row.name, row.region?.id, row.sharedWith]),
      [
        ["glass", "GLASS", "glass", []],
        ["brick", "BRICK", "brick", []],
        ["gone", "gone", undefined, []]
      ]
    );
    assert.deepEqual(overview.findZoneRow("brick")?.zone.settings, { strength: 4 });
    assert.equal(overview.findZoneRow("moss"), undefined);
  });

  test("names the newer zone a merged island resolves to, if any competes", () => {
    const competing = createOverview({ brick: { strength: 4 }, glass: "off" }, kMerged);
    assert.deepEqual(competing.findZoneRow("brick")?.sharedWith, ["GLASS"]);
    assert.deepEqual(competing.findZoneRow("glass")?.sharedWith, []);

    const alone = createOverview({ brick: { strength: 4 } }, { brick: 0, moss: 2 });
    assert.deepEqual(alone.findZoneRow("brick")?.sharedWith, []);
  });

  test("wrapFallback counts the wrapping islands a target governs that are not one rect", () => {
    const defaults = createOverview({}, { ...kMerged, moss: 8 });
    assert.deepEqual(defaults.wrapFallback(null), { islands: 1, remainder: true });

    const zoned = createOverview({ glass: { strength: 1 } }, kMerged);
    assert.deepEqual(zoned.wrapFallback(null), { islands: 0, remainder: true });
    assert.deepEqual(zoned.wrapFallback("glass"), { islands: 1, remainder: false });

    const clamped = createOverview({ glass: "off" }, kMerged, { border: "clamp" });
    assert.deepEqual(clamped.wrapFallback(null), { islands: 0, remainder: false });
    assert.deepEqual(clamped.wrapFallback("glass"), { islands: 0, remainder: false });
  });
});
