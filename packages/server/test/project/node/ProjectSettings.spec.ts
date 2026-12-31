// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { SettingsUpdateSections } from "#src/project/api.ts";
import { DEFAULT_PROJECT_SECTIONS } from "#src/project/ProjectSections.ts";
import {
  CHANGED_SECTIONS,
  SettingsHarness,
  VOXEL_MAP_KINDS
} from "../../helpers/SettingsHarness.ts";

describe("ProjectSettings.replace", () => {
  test("writes and audits every section, which its consumers and members get at once", async() => {
    await using harness = await SettingsHarness.open();
    const { project, admin } = harness;
    const kinds = {
      before: project.kindOptions(),
      after: harness.kindsWith({ voxelmap: { chunkSize: 8, regions: "xy" } })
    };

    const reply = await harness.update({
      ...CHANGED_SECTIONS,
      kinds: kinds.after,
      kindFilter: {
        hidden: ["voxelmodel", "voxelmap", "voxelmodel"]
      }
    });

    const runtimeOptions = {
      voxelmap: {
        regions: "xy"
      }
    };
    assert.partialDeepStrictEqual(project.file.data, CHANGED_SECTIONS);
    assert.deepEqual(project.file.kinds.get(VOXEL_MAP_KINDS), kinds.after[VOXEL_MAP_KINDS]);
    assert.equal(harness.voxelMapChunkSize, 8);
    assert.deepEqual(harness.policies, [CHANGED_SECTIONS.snapshot, CHANGED_SECTIONS.audit]);
    assert.partialDeepStrictEqual(reply, { ...CHANGED_SECTIONS, runtimeOptions });
    assert.deepEqual(harness.settings.sections(), { ...CHANGED_SECTIONS, runtimeOptions });
    assert.deepEqual(
      [project.physics, project.loop],
      [CHANGED_SECTIONS.physics, CHANGED_SECTIONS.loop]
    );
    assert.deepEqual(harness.audited().map(({ actor, change }) => [actor, change]), [
      { section: "kinds", ...kinds },
      ...([
        "kindFilter",
        "game",
        "physics",
        "layers",
        "loop",
        "snapshot",
        "audit",
        "links"
      ] as const).map((section) => {
        return {
          section,
          before: DEFAULT_PROJECT_SECTIONS[section],
          after: CHANGED_SECTIONS[section]
        };
      })
    ].map((change) => [{ type: "user", id: admin.id }, change]));

    const { revision } = harness.settings;
    await harness.update(CHANGED_SECTIONS);
    assert.equal(harness.settings.revision, revision);
  });

  test("writes nothing when a section is refused or the settings changed since they were read", async() => {
    await using harness = await SettingsHarness.open();
    const bob = await harness.register("Bob");
    const { revision, chunkSize } = {
      revision: harness.settings.revision,
      chunkSize: harness.voxelMapChunkSize
    };
    const access = harness.project.access.toJSON();
    const { member, spectator } = access.roles;
    const withoutSpectator = {
      ...access,
      defaultRole: "member",
      roles: { member }
    };

    for (const [sections, code] of [
      [{
        kinds: harness.kindsWith({ voxelmap: { chunkSize: 8 } }),
        kindFilter: { hidden: ["unknown"] }
      }, "InvalidSettingsError"],
      [{ kinds: harness.kindsWith({ voxelmap: { chunkSize: -1 } }) }, "InvalidSettingsError"],
      [{ kinds: {} }, "InvalidSettingsError"],
      [{
        access: { access: withoutSpectator, renamedRoles: { spectator: "member" } }
      }, "InvalidSettingsError"],
      [{
        access: {
          access: { ...access, defaultRole: "all", roles: { all: spectator } },
          renamedRoles: { spectator: "all", member: "all" }
        }
      }, "InvalidSettingsError"],
      [{ access: { access: withoutSpectator, renamedRoles: {} } }, "RoleInUseError"]
    ] satisfies [SettingsUpdateSections, string][]) {
      await assert.rejects(harness.update(sections), { name: code });
    }
    function neverAsked(): void {
      assert.fail("asked to confirm a refused change");
    }
    await assert.rejects(
      harness.settings.replace(bob, { revision, sections: CHANGED_SECTIONS }, neverAsked),
      { name: "ProjectRightRefusedError" }
    );
    await assert.rejects(
      harness.settings.replace(harness.admin, { revision: "stale", sections: CHANGED_SECTIONS }, neverAsked),
      { name: "StaleSettingsError" }
    );

    assert.equal(harness.settings.revision, revision);
    assert.equal(harness.voxelMapChunkSize, chunkSize);
    assert.equal(harness.realm.member(bob.id)?.role, "spectator");
    assert.deepEqual(harness.audited(), []);

    const { game } = CHANGED_SECTIONS;
    await harness.update({ game });
    await assert.rejects(harness.update({ game: { start: null } }, revision), {
      name: "StaleSettingsError"
    });
    assert.deepEqual(harness.settings.sections().game, game);
  });

  test("applies new access rules at once, reconnecting only the holders of a changed role", async() => {
    await using harness = await SettingsHarness.open();
    const bob = await harness.register("Bob");
    const access = harness.project.access.toJSON();

    await harness.update({
      access: {
        access: {
          ...access,
          join: "invite",
          defaultRole: "reviewer",
          roles: {
            ...access.roles,
            spectator: { "studio.$export": "write" },
            reviewer: { "studio.$settings": "read" }
          }
        },
        renamedRoles: {}
      }
    });

    assert.deepEqual(harness.revoked, [bob.id]);
    assert.equal(harness.realm.joinMode, "invite");
    assert.equal(harness.realm.roles.defaultRole, "reviewer");
    assert.deepEqual([...harness.realm.roles], ["admin", "member", "spectator", "reviewer"]);
    assert.equal(harness.project.access.projectRights("spectator").allows("export"), true);
    const reviewer = {
      ...bob,
      role: "reviewer"
    };
    assert.equal(harness.settings.read(reviewer).access, undefined);
    assert.equal(harness.settings.read(harness.admin).access?.join, "invite");
  });

  test("keeps the accounts of a renamed role, revoked once", async() => {
    await using harness = await SettingsHarness.open();
    const bob = await harness.register("Bob");
    const access = harness.project.access.toJSON();

    await harness.update({
      access: {
        access: {
          ...access,
          defaultRole: "viewer",
          roles: {
            member: access.roles.member,
            viewer: access.roles.spectator
          }
        },
        renamedRoles: {
          spectator: "viewer"
        }
      }
    });

    assert.equal(harness.realm.member(bob.id)?.role, "viewer");
    assert.deepEqual([...harness.realm.roles], ["admin", "member", "viewer"]);
    assert.deepEqual(harness.revoked, [bob.id]);
  });
});

describe("ProjectSettings.read", () => {
  test("hands each read its own kind option sections", async() => {
    await using harness = await SettingsHarness.open();
    const { kinds } = harness.settings.read(harness.admin);
    const expected = structuredClone(kinds);

    kinds[0].sections[0].fields.length = 0;
    kinds[0].sections[0].groups.length = 0;

    assert.deepEqual(harness.settings.read(harness.admin).kinds, expected);
  });

  test("offers the blockset default size as one field counted in tiles", async() => {
    await using harness = await SettingsHarness.open();

    const blockset = harness.settings.read(harness.admin).kinds
      .find(({ name }) => name === VOXEL_MAP_KINDS)
      ?.sections.find(({ label }) => label === "Blockset");

    assert.deepEqual(blockset?.groups, []);
    assert.deepEqual(blockset?.fields.find(({ type }) => type === "vector2"), {
      type: "vector2",
      path: ["blockset", "defaultGrid"],
      label: "Default size (tiles)",
      min: 1,
      max: Number.MAX_SAFE_INTEGER,
      default: {
        x: 8,
        y: 8
      }
    });
  });
});
