// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { OfflineGame } from "#src/offline/OfflineGame.ts";
import { PLAY_ROOT } from "#src/offline/protocol.ts";
import { PlayerPage } from "#src/play/PlayerPage.ts";
import type { GameSection } from "#src/settings/GameSettings.ts";
import { GameProject } from "../helpers/gameProject.ts";
import { MOON_SETTINGS } from "../helpers/gameSettings.ts";
import { builtPlayer } from "../helpers/offlineGame.ts";

interface Answer {
  status: number;
  contentType: string;
  cacheControl: string;
  text: string;
}

function answering(
  project: GameProject,
  section: GameSection = { start: null }
): (path: string) => Promise<Answer> {
  const game = new OfflineGame({
    backend: project.backend,
    settings: {
      game: section,
      ...MOON_SETTINGS
    },
    page: async() => "<html><head></head><body></body></html>",
    player: builtPlayer
  });

  return async(path) => {
    const { body, ...answer } = await game.respond(new URL(path, PLAY_ROOT));

    return {
      ...answer,
      text: new TextDecoder().decode(body)
    };
  };
}

describe("OfflineGame", () => {
  test("serves the play page with an import map of the project's scripts", async() => {
    await using project = await GameProject.open();
    const script = await project.create("scripts/Player.ts", "export {};");
    const { revision } = project.backend.catalog.record(script) ?? assert.fail();

    const { status, text } = await answering(project)("play/?start=arena&offline=studio");

    assert.equal(status, 200);
    assert.equal(
      PlayerPage.parse(text).imports["../api/game/modules/scripts/Player"],
      `../api/game/modules/scripts/Player.ts.js?revision=${revision}`
    );
  });

  test("serves the played scene's manifest with the offline settings, and each build at its URL", async() => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    const texture = await project.create("textures/grass.png", "png");
    await project.create("scripts/my player.ts", "export const speed = 1;");
    const answer = answering(project);

    const manifest = JSON.parse((await answer(`api/game/?start=${scene}`)).text);

    assert.equal(manifest.start, scene);
    assert.partialDeepStrictEqual(manifest, {
      physics: MOON_SETTINGS.physics,
      loop: MOON_SETTINGS.loop
    });
    for (const [path, contentType, cacheControl, text] of [
      [manifest.artifacts[texture], "image/png", "private, max-age=31536000, immutable", "png"],
      [
        "modules/scripts/my%20player.ts.js?revision=older",
        "text/javascript",
        "private, no-cache",
        "export const speed = 1;"
      ]
    ]) {
      assert.deepEqual(await answer(`api/game/${path}`), {
        status: 200,
        contentType,
        cacheControl,
        text
      });
    }
  });

  test("answers what it cannot serve with the status and code the server gives", async() => {
    await using project = await GameProject.open();
    await project.create("scripts/Bad.ts", "import \"lodash\";");
    const answer = answering(project);

    for (const [path, status, code] of [
      ["api/game/modules/scripts/Bad.ts.js", 422, "build-failed"],
      ["api/game/modules/%E0%A4%A.js", 404, "not-found"],
      ["api/game/physics/backend.js", 404, "not-found"],
      ["api/game/?start=missing", 404, "not-found"],
      ["api/game/export", 409, "not-exportable"],
      ["assets/play.js", 404, "not-found"]
    ] as const) {
      const refused = await answer(path);

      assert.deepEqual([refused.status, JSON.parse(refused.text).code], [status, code], path);
    }
  });

  test("exports the game once a default scene is set", async() => {
    await using project = await GameProject.open();
    const section: GameSection = { start: null };
    const answer = answering(project, section);

    section.start = await project.create("levels/arena.scene.json");
    const { contentType, text } = await answer("api/game/export");

    assert.equal(contentType, "application/zip");
    assert.equal(text.slice(0, 2), "PK");
  });
});
