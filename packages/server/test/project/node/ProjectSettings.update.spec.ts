// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DEFAULT_PHYSICS } from "#src/project/ProjectSections.ts";
import { InvalidSettingsError } from "#src/project/node/errors/InvalidSettingsError.ts";
import { StaleSettingsError } from "#src/project/node/errors/StaleSettingsError.ts";
import { settingsHarness } from "../../helpers/settingsHarness.ts";

// CONSTANTS
const kVoxelMapKinds = "@jolly-pixel/asset.voxel-map";

describe("ProjectSettings.replace with several sections", () => {
  test("writes every section of a batch and audits each one", async() => {
    await using harness = await settingsHarness();
    const admin = await harness.register("Alice");
    const physics = { ...DEFAULT_PHYSICS, gravity: { x: 0, y: -1.62, z: 0 } };

    await harness.updateAll(admin, {
      kindFilter: {
        hidden: ["voxelmap"]
      },
      physics
    });

    assert.deepEqual(harness.project.file.data.kindFilter, { hidden: ["voxelmap"] });
    assert.deepEqual(harness.project.file.data.physics, physics);
    assert.deepEqual(harness.auditedSettings().map(({ change }) => change), [
      {
        section: "kindFilter",
        before: { hidden: [] },
        after: { hidden: ["voxelmap"] }
      },
      {
        section: "physics",
        before: DEFAULT_PHYSICS,
        after: physics
      }
    ]);
  });

  test("writes no section of a batch when one is invalid", async() => {
    await using harness = await settingsHarness();
    const admin = await harness.register("Alice");

    const kinds = Object.fromEntries(
      harness.settings.read(admin).kinds.map(({ name, options }) => [name, options])
    );
    const chunkSize = harness.voxelMapChunkSize();

    await assert.rejects(
      harness.updateAll(admin, {
        kinds: {
          ...kinds,
          [kVoxelMapKinds]: {
            voxelmap: {
              chunkSize: 8
            }
          }
        },
        kindFilter: {
          hidden: ["unknown"]
        }
      }),
      InvalidSettingsError
    );

    assert.equal(harness.voxelMapChunkSize(), chunkSize);
    assert.deepEqual(
      harness.project.file.kinds.get(kVoxelMapKinds),
      kinds[kVoxelMapKinds]
    );
    assert.deepEqual(harness.auditedSettings(), []);
  });

  test("refuses a batch read before another save, leaving the settings as saved", async() => {
    await using harness = await settingsHarness();
    const admin = await harness.register("Alice");
    const { revision } = harness.settings.read(admin);
    await harness.update(admin, "game", { start: "arena" });

    await assert.rejects(
      harness.settings.replace(admin, {
        revision,
        sections: {
          game: {
            start: null
          }
        }
      }),
      StaleSettingsError
    );

    assert.deepEqual(harness.settings.sections().game, { start: "arena" });
  });
});

describe("ProjectSettings.read", () => {
  test("hands each read its own kind option sections", async() => {
    await using harness = await settingsHarness();
    const admin = await harness.register("Alice");
    const first = harness.settings.read(admin);
    const expected = structuredClone(first.kinds);
    assert.notEqual(expected[0].sections.length, 0);

    first.kinds[0].sections.length = 0;

    assert.deepEqual(harness.settings.read(admin).kinds, expected);
  });

  test("offers the blockset default size as one field counted in tiles", async() => {
    await using harness = await settingsHarness();
    const admin = await harness.register("Alice");

    const blockset = harness.settings.read(admin).kinds
      .find(({ name }) => name === kVoxelMapKinds)
      ?.sections.find(({ label }) => label === "Blockset");

    assert.deepEqual(blockset?.groups, []);
    assert.deepEqual(
      blockset?.fields.find(({ type }) => type === "vector2"),
      {
        type: "vector2",
        path: ["blockset", "defaultGrid"],
        label: "Default size (tiles)",
        min: 1,
        max: Number.MAX_SAFE_INTEGER,
        default: {
          x: 8,
          y: 8
        }
      }
    );
  });

  test("shares the runtime options of a kind once the project sets them", async() => {
    await using harness = await settingsHarness();
    const admin = await harness.register("Alice");
    const before = harness.settings.read(admin);

    const reply = await harness.update(admin, "kinds", {
      ...Object.fromEntries(
        before.kinds.map(({ name, options }) => [name, options])
      ),
      [kVoxelMapKinds]: {
        voxelmap: {
          regions: "xy"
        }
      }
    });

    assert.deepEqual(before.runtimeOptions, {});
    assert.deepEqual(reply.runtimeOptions, {
      voxelmap: {
        regions: "xy"
      }
    });
    assert.deepEqual(harness.settings.sections().runtimeOptions, reply.runtimeOptions);
    assert.deepEqual(harness.project.runtimeOptions, reply.runtimeOptions);
  });
});
