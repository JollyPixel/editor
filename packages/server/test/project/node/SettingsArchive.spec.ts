// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_LOOP,
  DEFAULT_PHYSICS
} from "@jolly-pixel/game";

// Import Internal Dependencies
import {
  archivedSettings,
  readArchivedSettings
} from "#src/project/node/SettingsArchive.ts";
import { DEFAULT_PROJECT_SECTIONS } from "#src/project/ProjectSections.ts";
import {
  CHANGED_SECTIONS,
  SettingsHarness,
  VOXEL_MAP_KINDS
} from "../../helpers/SettingsHarness.ts";

describe("ProjectSettings.restore", () => {
  test("restores the archived sections, not the server's, into another project and audits each", async() => {
    await using source = await SettingsHarness.open();
    await source.update({
      ...CHANGED_SECTIONS,
      kinds: source.kindsWith({ voxelmap: { chunkSize: 8 } }),
      access: {
        access: {
          ...source.project.access.toJSON(),
          join: "invite",
          description: "A castle on a hill"
        },
        renamedRoles: {}
      }
    });
    await using target = await SettingsHarness.open();

    await target.settings.restore(target.admin, archivedSettings(source.project).sections);

    const { snapshot, audit } = DEFAULT_PROJECT_SECTIONS;
    assert.equal(target.voxelMapChunkSize, 8);
    assert.equal(target.project.access.description, "A castle on a hill");
    assert.equal(target.project.access.join, "request");
    assert.deepEqual(target.project.sections(), { ...CHANGED_SECTIONS, snapshot, audit });
    assert.deepEqual(
      target.audited().map(({ actor, change }) => [actor, change.section]),
      ["kinds", "access", "kindFilter", "game", "physics", "layers", "loop", "links"]
        .map((section) => [{ type: "user", id: target.admin.id }, section])
    );
  });

  test("leaves out kinds and kind packages the project lacks", async() => {
    await using harness = await SettingsHarness.open();
    const { kinds } = archivedSettings(harness.project).sections;

    await harness.settings.restore(harness.admin, {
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
    assert.deepEqual(archivedSettings(harness.project).sections.kinds, kinds);
  });

  test("writes no section when a kind package rejects its archived options", async() => {
    await using harness = await SettingsHarness.open();
    const { revision } = harness.settings;

    await assert.rejects(harness.settings.restore(harness.admin, {
      kinds: {
        [VOXEL_MAP_KINDS]: {
          voxelmap: {
            chunkSize: -1
          }
        }
      },
      game: CHANGED_SECTIONS.game
    }), { name: "InvalidSettingsError" });
    await harness.settings.restore(harness.admin, {});

    assert.equal(harness.settings.revision, revision);
    assert.deepEqual(harness.audited(), []);
  });
});

describe("readArchivedSettings", () => {
  test("drops the sections it does not archive, reading none from an archive without settings", () => {
    const { game, snapshot } = CHANGED_SECTIONS;

    assert.deepEqual(readArchivedSettings(undefined), {});
    assert.deepEqual(readArchivedSettings({
      version: 1,
      sections: {
        game,
        snapshot,
        weather: {
          rain: true
        }
      }
    }), { game });
  });

  test("refuses an invalid section or another version", () => {
    for (const archived of [
      { version: 1, sections: { physics: { ...DEFAULT_PHYSICS, engine: "../jolt" } } },
      { version: 1, sections: { loop: { ...DEFAULT_LOOP, fixedFps: 0 } } },
      { version: 2, sections: {} }
    ]) {
      assert.throws(() => readArchivedSettings(archived), {
        name: "InvalidSettingsError"
      }, JSON.stringify(archived));
    }
  });
});
