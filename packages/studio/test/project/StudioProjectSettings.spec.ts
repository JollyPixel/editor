// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  DEFAULT_PROJECT_SECTIONS,
  KindFilter,
  ProjectRights,
  projectSectionsSchema,
  type ProjectSettingsReply,
  type SettingsUpdate
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ApiRequestError } from "../../src/api/errors/ApiRequestError.ts";
import {
  GAME_CHANGE,
  KIND_FILTER_CHANGE,
  LINKS_CHANGE,
  StudioProjectSettings
} from "../../src/project/StudioProjectSettings.ts";
import { DEFAULT_SECTIONS } from "../helpers/gameSettings.ts";

async function settingsHarness() {
  let reads = 0;
  let revision = 1;
  let reply: ProjectSettingsReply = {
    revision: "1",
    name: "project",
    editors: [],
    kinds: [],
    available: [],
    physicsPackages: [],
    ...DEFAULT_PROJECT_SECTIONS,
    runtimeOptions: {}
  };
  const updates: SettingsUpdate[] = [];
  function saveElsewhere(
    sections: SettingsUpdate["sections"]
  ): ProjectSettingsReply {
    reply = {
      ...reply,
      ...projectSectionsSchema.partial().parse(sections),
      revision: String(++revision)
    };

    return reply;
  }
  const project = new StudioProjectSettings({
    read: async() => {
      reads++;

      return reply;
    },
    replace: async(update) => {
      const sent: SettingsUpdate = JSON.parse(JSON.stringify(update));
      updates.push(sent);
      if (sent.revision !== reply.revision) {
        throw new ApiRequestError(409, "stale", "stale-settings");
      }

      return saveElsewhere(sent.sections);
    }
  }, ProjectRights.NONE, DEFAULT_SECTIONS);
  await project.load();

  return {
    project,
    game: project.drafts.section("game"),
    updates,
    saveElsewhere,
    reads: () => reads
  };
}

describe("StudioProjectSettings", () => {
  test("announces each shared section only when a reply changes it", async() => {
    const { project, game } = await settingsHarness();
    const changes: string[] = [];
    for (const type of [KIND_FILTER_CHANGE, GAME_CHANGE, LINKS_CHANGE]) {
      project.addEventListener(type, () => changes.push(type));
    }

    for (const [type, edit] of [
      [KIND_FILTER_CHANGE, () => project.drafts.edit("kindFilter", new KindFilter(["voxelmodel"]))],
      [GAME_CHANGE, () => game.edit({ start: "arena" })],
      [LINKS_CHANGE, () => project.drafts.edit("links", project.links.with("https://x.com/castle"))]
    ] as const) {
      edit();
      await project.save();
      await project.load();

      assert.deepEqual(changes.splice(0), [type]);
    }
    assert.deepEqual(project.kindFilter.hidden, ["voxelmodel"]);
    assert.deepEqual(project.game, { start: "arena" });
    assert.deepEqual(project.links.toJSON(), ["https://x.com/castle"]);
  });

  test("saves every changed section in one update with the read revision, then drops the drafts", async() => {
    const { project, game, updates } = await settingsHarness();
    const physics = project.drafts.section("physics");
    assert.ok(physics.saved !== null);

    physics.edit(physics.saved);
    game.edit({ start: null });
    assert.equal(project.drafts.changed, false);
    project.drafts.section("kindFilter").edit(new KindFilter(["voxelmap"]));
    game.edit({ start: "arena" });
    assert.equal(project.drafts.changed, true);
    assert.equal(await project.save(), true);

    assert.deepEqual(updates, [
      {
        revision: "1",
        sections: {
          kindFilter: { hidden: ["voxelmap"] },
          game: { start: "arena" }
        }
      }
    ]);
    assert.equal(project.drafts.changed, false);
    assert.deepEqual(game.current, { start: "arena" });
  });

  test("keeps the drafts and flags a conflict until it overwrites or reloads", async() => {
    for (const [settle, start] of [["overwrite", "arena"], ["reload", "lobby"]] as const) {
      const { project, game, saveElsewhere } = await settingsHarness();
      saveElsewhere({ game: { start: "lobby" } });
      game.edit({ start: "arena" });

      assert.equal(await project.save(), false);
      assert.deepEqual([project.conflict, project.drafts.changed], [true, true]);
      await project[settle]();

      assert.deepEqual([project.conflict, project.drafts.changed], [false, false]);
      assert.deepEqual([project.game, game.current], [{ start }, { start }]);
    }
  });

  test("reports another failure without calling it a conflict", async() => {
    const project = new StudioProjectSettings({
      read: () => Promise.reject(new ApiRequestError(500, "disk full", "invalid-request")),
      replace: () => assert.fail()
    }, ProjectRights.NONE, DEFAULT_SECTIONS);

    await project.load();

    assert.deepEqual([project.error, project.conflict], ["disk full", false]);
  });

  test("clears the conflict when the settings saved elsewhere already hold the edit", async() => {
    const { project, game, updates, saveElsewhere } = await settingsHarness();
    game.edit({ start: "arena" });
    saveElsewhere({ game: { start: "arena" } });

    assert.equal(await project.save(), false);
    assert.equal(project.conflict, true);
    assert.equal(await project.overwrite(), false);
    assert.deepEqual([project.conflict, project.drafts.changed], [false, false]);
    assert.equal(updates.length, 1);
  });

  test("shares one read between overlapping loads", async() => {
    const { project, reads } = await settingsHarness();

    await Promise.all([project.load(), project.load()]);

    assert.equal(reads(), 2);
  });
});
