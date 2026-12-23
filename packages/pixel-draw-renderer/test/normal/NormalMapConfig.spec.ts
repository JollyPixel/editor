// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { NormalMapConfig } from "#src/normal/NormalMapConfig.ts";
import {
  InvalidNormalMapSettingsError
} from "#src/normal/errors/InvalidNormalMapSettingsError.ts";
import type { NormalMapData } from "#src/normal/types.ts";

function validData(): NormalMapData {
  return {
    defaults: {
      height: "luminance",
      invert: false,
      strength: 2,
      border: "wrap",
      bevel: { width: 1, profile: "round" },
      edgeIntensity: 1,
      levels: 0
    },
    zones: [
      {
        regionId: "brick",
        settings: {
          height: "regions",
          strength: 4,
          bevel: { width: 2, profile: "linear" }
        }
      },
      {
        regionId: "glass",
        settings: "off"
      }
    ]
  };
}

describe("NormalMapConfig", () => {
  test("create overrides the spec defaults", () => {
    const { defaults } = validData();

    assert.deepEqual(NormalMapConfig.create().toJSON(), { defaults, zones: [] });
    assert.deepEqual(
      NormalMapConfig.create({ border: "bevel" }).defaults,
      { ...defaults, border: "bevel" }
    );
  });

  test("parse round-trips valid data without its unknown keys", () => {
    const data = validData();

    assert.deepEqual(
      NormalMapConfig.parse({
        ...data,
        defaults: { ...data.defaults, extra: true }
      })?.toJSON(),
      data
    );
  });

  test("rejects invalid settings, in the defaults or in a zone", () => {
    const { defaults } = validData();

    for (const patch of [
      { height: "depth" },
      { invert: 1 },
      { strength: -1 },
      { strength: Number.NaN },
      { border: "mirror" },
      { bevel: { width: 0, profile: "round" } },
      { bevel: { width: 1, profile: "square" } },
      { bevel: null },
      { edgeIntensity: -1 },
      { levels: 4 },
      { levels: 1 }
    ]) {
      const invalid = { ...defaults, ...patch } as typeof defaults;
      const zone = { regionId: "a", settings: invalid };
      const label = JSON.stringify(patch);

      assert.equal(NormalMapConfig.parse({ defaults: invalid, zones: [] }), null, label);
      assert.equal(NormalMapConfig.parse({ defaults, zones: [zone] }), null, label);
      for (const run of [
        () => NormalMapConfig.create(invalid),
        () => NormalMapConfig.create().withDefaults(invalid),
        () => NormalMapConfig.create().withZone(zone)
      ]) {
        assert.throws(run, InvalidNormalMapSettingsError, label);
      }
    }
  });

  test("rejects incomplete defaults and malformed zones", () => {
    const { defaults, zones } = validData();
    const { strength: _strength, ...incomplete } = defaults;

    for (const value of [
      null,
      "normal",
      [],
      { defaults },
      { defaults, zones: {} },
      { defaults: [], zones },
      { defaults: incomplete, zones },
      { defaults, zones: [...zones, zones[0]] },
      { defaults, zones: [null] },
      { defaults, zones: [{ regionId: "", settings: "off" }] },
      { defaults, zones: [{ regionId: "a", settings: null }] }
    ]) {
      assert.equal(NormalMapConfig.parse(value), null, JSON.stringify(value));
    }
    assert.throws(
      () => NormalMapConfig.from({ defaults: incomplete as typeof defaults, zones }),
      InvalidNormalMapSettingsError
    );
    assert.throws(
      () => NormalMapConfig.from({ defaults, zones: [...zones, zones[0]] }),
      RangeError
    );
  });

  test("withZone inserts a new zone, or replaces an existing one in place", () => {
    const config = NormalMapConfig.from(validData());
    const moss = {
      regionId: "moss",
      settings: { invert: true }
    };

    for (const [index, expected] of [
      [undefined, ["brick", "glass", "moss"]],
      [0, ["moss", "brick", "glass"]],
      [-3, ["moss", "brick", "glass"]],
      [9, ["brick", "glass", "moss"]]
    ] as const) {
      assert.deepEqual(
        config.withZone(moss, index).zones.map((zone) => zone.regionId),
        expected
      );
    }
    const replaced = config.withZone({ regionId: "brick", settings: "off" }, 1);
    assert.equal(replaced.indexOf("brick"), 0);
    assert.equal(replaced.findZone("brick")?.settings, "off");
  });

  test("withoutZone removes the zone and returns the same config when absent", () => {
    const config = NormalMapConfig.from(validData());

    assert.equal(config.withoutZone("unknown"), config);
    assert.deepEqual(
      config.withoutZone("brick").zones,
      [{ regionId: "glass", settings: "off" }]
    );
  });

  test("is immutable and shares nothing with its data", () => {
    const data = validData();
    const config = NormalMapConfig.from(data);

    for (const exposed of [data, config.toJSON()]) {
      exposed.zones[0].regionId = "changed";
      exposed.defaults.bevel.width = 9;
      assert.deepEqual(config.toJSON(), validData());
    }
    for (const value of [
      config.defaults,
      config.defaults.bevel,
      config.zones,
      config.zones[0],
      config.zones[0].settings
    ]) {
      assert.ok(Object.isFrozen(value));
    }
  });

  test("resolve merges the newest matching zone over the defaults", () => {
    const { defaults, zones } = validData();
    const config = NormalMapConfig.from({ defaults, zones });

    assert.equal(config.resolve(["other"]), config.defaults);
    assert.deepEqual(
      config.resolve(["brick"]),
      Object.assign({}, defaults, zones[0].settings)
    );
    assert.equal(config.resolve(["brick", "glass"]), "off");
    assert.equal(config.winningZone(["glass", "brick"])?.regionId, "glass");
  });
});
