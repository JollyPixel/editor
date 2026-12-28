// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { UnknownAssetError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  GameProject,
  gameAccount
} from "../../helpers/gameProject.ts";

describe("ProjectGame", () => {
  test("plays only the assets the account's role opens", async() => {
    await using project = await GameProject.open();
    const scene = await project.create("levels/arena.scene.json");
    const texture = await project.create("textures/grass.png", "png");
    const player = project.game.playable(gameAccount("player"));
    const tester = project.game.playable(gameAccount("tester"));

    assert.deepEqual(
      Object.keys(player.manifest(scene).artifacts).sort(),
      [scene, texture].sort()
    );
    assert.deepEqual(Object.keys(tester.manifest(scene).artifacts), [scene]);
    await assert.rejects(tester.artifact(texture, "any"), UnknownAssetError);
  });
});
