// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GameBuildError } from "#src/game/errors/GameBuildError.ts";
import { UnknownAssetError } from "#src/project/errors/UnknownAssetError.ts";
import {
  GameProject,
  gameAccount
} from "../../helpers/gameProject.ts";

// CONSTANTS
const kImmutable = "private, max-age=31536000, immutable";
const kRevalidate = "private, no-cache";

describe("ProjectGame", () => {
  test("lists the assets the account opens, and starts only from a scene among them", async() => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    const texture = await project.create("textures/grass.png", "png");
    const revision = project.backend.catalog.record(texture)?.revision ?? assert.fail();

    const playable = project.game.playable(gameAccount("player"));
    const player = playable.manifest(scene);
    const tester = project.game.playable(gameAccount("tester")).manifest(scene);

    assert.equal(player.start, scene);
    assert.deepEqual(player.assets.assets.find(({ id }) => id === texture), {
      id: texture,
      kind: "texture",
      path: "textures/grass.png",
      revision
    });
    assert.equal(
      player.artifacts[texture],
      `builds/${texture}/${encodeURIComponent(revision)}/grass.png`
    );
    assert.deepEqual(tester.assets.assets.map(({ id }) => id), [scene]);
    assert.deepEqual(Object.keys(tester.artifacts), [scene]);
    for (const start of [texture, "missing"]) {
      assert.throws(() => playable.manifest(start), UnknownAssetError, start);
    }
  });

  test("serves an artifact, for good only at the current revision", async() => {
    await using project = await GameProject.open();
    const texture = await project.create("textures/grass.png", "png");
    const player = project.game.playable(gameAccount("player"));

    for (const [revision, cacheControl] of [
      [project.backend.catalog.record(texture)?.revision, kImmutable],
      ["older", kRevalidate]
    ]) {
      assert.deepEqual(await player.artifact(texture, revision), {
        type: "image/png",
        bytes: new TextEncoder().encode("png"),
        cacheControl
      });
    }
  });

  test("serves each script at its own module path, for good only at the current revision", async() => {
    await using project = await GameProject.open();
    const typed = await project.create("scripts/my util.ts", "export const typed = 1;");
    await project.create("scripts/my util.js", "export const plain = 1;");
    const player = project.game.playable(gameAccount("player"));
    const revision = project.backend.catalog.record(typed)?.revision;

    for (const [path, version, code, cacheControl] of [
      ["scripts/my util.ts.js", revision, "export const typed = 1;", kImmutable],
      ["scripts/my util.ts.js", undefined, "export const typed = 1;", kRevalidate],
      ["scripts/my util.js.js", undefined, "export const plain = 1;", kRevalidate]
    ] as const) {
      const module = await player.module(path, version);

      assert.equal(new TextDecoder().decode(module.bytes), code);
      assert.equal(module.type, "text/javascript");
      assert.equal(module.cacheControl, cacheControl);
    }
    for (const path of ["scripts/my util.ts", "scripts/my util.js"]) {
      await assert.rejects(player.module(path, revision), UnknownAssetError, path);
    }
  });

  test("hides an asset the account cannot open, and names the one a build refuses", async() => {
    await using project = await GameProject.open();
    const texture = await project.create("textures/grass.png", "png");
    const map = await project.create("maps/overworld.voxelmap.json");

    await assert.rejects(
      project.game.playable(gameAccount("tester")).artifact(texture, "any"),
      UnknownAssetError
    );
    await assert.rejects(
      project.game.playable(gameAccount("player")).artifact(map, "any"),
      (error) => error instanceof GameBuildError &&
        error.message.startsWith("\"maps/overworld.voxelmap.json\" cannot be built")
    );
  });
});
