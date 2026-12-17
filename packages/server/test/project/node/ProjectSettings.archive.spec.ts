// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  DEFAULT_PHYSICS,
  DEFAULT_PROJECT_SECTIONS,
  type LoopSection
} from "#src/project/ProjectSections.ts";
import { archivedSettings } from "#src/project/node/SettingsArchive.ts";
import { InvalidSettingsError } from "#src/project/node/errors/InvalidSettingsError.ts";
import { settingsHarness } from "../../helpers/settingsHarness.ts";

// CONSTANTS
const kVoxelMapKinds = "@jolly-pixel/asset.voxel-map";
const kPhysics = {
  ...DEFAULT_PHYSICS,
  gravity: {
    x: 0,
    y: -1.62,
    z: 0
  }
};
const kLinks = ["https://x.com/castle"];
const kLayers = {
  render: ["World", "", "UI"],
  collision: ["Players"]
};
const kLoop: LoopSection = {
  fixedFps: 30,
  frameRate: "capped",
  maxFps: 30,
  smoothPacing: true
};

describe("ProjectSettings archive", () => {
  test("restores the archived sections into another project and audits each one", async() => {
    await using source = await settingsHarness();
    const owner = await source.register("Alice");
    const kinds = Object.fromEntries(
      source.settings.read(owner).kinds.map(({ name, options }) => [name, options])
    );
    await source.updateAll(owner, {
      kinds: {
        ...kinds,
        [kVoxelMapKinds]: {
          voxelmap: {
            chunkSize: 8
          }
        }
      },
      access: {
        access: {
          ...source.project.access.toJSON(),
          description: "A castle on a hill"
        },
        renamedRoles: {}
      },
      kindFilter: {
        hidden: ["voxelmodel"]
      },
      game: {
        start: "scene-castle"
      },
      physics: kPhysics,
      layers: kLayers,
      loop: kLoop,
      voxels: { regions: "xy" },
      links: kLinks,
      snapshot: {
        delay: 500,
        maxDelay: 10_000
      },
      audit: {
        keepRowsDays: 365,
        keepVersionsDays: null
      }
    });
    await using target = await settingsHarness();
    const importer = await target.register("Bob");

    await target.settings.restore(importer, archivedSettings(source.project).sections);

    const restored = target.settings.sections();
    assert.equal(target.voxelMapChunkSize(), 8);
    assert.equal(target.project.access.toJSON().description, "A castle on a hill");
    assert.deepEqual(restored.kindFilter, { hidden: ["voxelmodel"] });
    assert.deepEqual(restored.game, { start: "scene-castle" });
    assert.deepEqual(restored.physics, kPhysics);
    assert.deepEqual(restored.layers, kLayers);
    assert.deepEqual(restored.loop, kLoop);
    assert.deepEqual(restored.voxels, { regions: "xy" });
    assert.deepEqual(restored.links, kLinks);
    assert.deepEqual(restored.snapshot, DEFAULT_PROJECT_SECTIONS.snapshot);
    assert.deepEqual(restored.audit, DEFAULT_PROJECT_SECTIONS.audit);
    const actor = {
      type: "user",
      id: importer.id
    };
    assert.deepEqual(
      target.auditedSettings().map((entry) => [entry.actor, entry.change.section]),
      [
        [actor, "kinds"],
        [actor, "access"],
        [actor, "kindFilter"],
        [actor, "game"],
        [actor, "physics"],
        [actor, "layers"],
        [actor, "loop"],
        [actor, "voxels"],
        [actor, "links"]
      ]
    );
  });

  test("leaves out kinds and kind packages the project lacks", async() => {
    await using harness = await settingsHarness();
    const owner = await harness.register("Alice");
    const before = archivedSettings(harness.project);

    await harness.settings.restore(owner, {
      kinds: {
        "@jolly-pixel/asset.unknown": {
          unknown: {}
        }
      },
      kindFilter: {
        hidden: ["voxelmap", "unknown"]
      }
    });

    assert.deepEqual(harness.settings.sections().kindFilter, { hidden: ["voxelmap"] });
    assert.deepEqual(
      archivedSettings(harness.project).sections.kinds,
      before.sections.kinds
    );
  });

  test("writes no section when a kind package rejects its archived options", async() => {
    await using harness = await settingsHarness();
    const owner = await harness.register("Alice");
    const revision = harness.settings.revision;

    await assert.rejects(
      harness.settings.restore(owner, {
        kinds: {
          [kVoxelMapKinds]: {
            voxelmap: {
              chunkSize: -1
            }
          }
        },
        game: {
          start: "scene-castle"
        }
      }),
      InvalidSettingsError
    );
    await harness.settings.restore(owner, {});

    assert.equal(harness.settings.revision, revision);
    assert.deepEqual(harness.auditedSettings(), []);
  });
});
