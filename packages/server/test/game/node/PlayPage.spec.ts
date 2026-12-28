// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PlayerPage,
  physicsImport
} from "@jolly-pixel/game";

// Import Internal Dependencies
import { PlayPage } from "#src/game/node/PlayPage.ts";
import {
  PASSED_ON_STATUS,
  listen,
  type PagesServer
} from "#src/testing.ts";
import {
  GameProject,
  gameAccount
} from "../../helpers/gameProject.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kPage = "<html><head><script type=\"importmap\">" +
  "{\"imports\":{\"three\":\"../assets/three.js\"}}</script></head></html>";
const kSessionCookie = "session=player";

function servePlayPage(
  { game }: GameProject,
  html = () => Promise.resolve(kPage)
): Promise<PagesServer> {
  return listen(new PlayPage({
    page: {
      html
    },
    game,
    realm: {
      signedIn: (headers) => (headers.cookie === kSessionCookie ?
        gameAccount("player") :
        null)
    }
  }).middleware);
}

describe("PlayPage", () => {
  test("maps the signed-in account's scripts to their build URLs, and passes other pages on", async() => {
    await using project = await GameProject.open();
    const script = await project.create("scripts/Player.ts", "export {};");
    const scene = await project.create("levels/arena.scene.json");
    await using server = await servePlayPage(project);

    const response = await server.fetch(`/play/?start=${scene}`, {
      headers: {
        cookie: kSessionCookie
      }
    });

    const { imports } = PlayerPage.parse(await response.text());
    const { artifacts } = project.game.playable(gameAccount("player")).manifest(scene);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(imports.three, "../assets/three.js");
    assert.equal(
      imports["../api/game/modules/scripts/Player"],
      `../api/game/${artifacts[script]}`
    );
    assert.equal(await (await server.fetch("/play/index.html")).text(), kPage);
    assert.equal((await server.fetch("/play/assets/three.js")).status, PASSED_ON_STATUS);
  });

  test("maps a physics engine the project installs to the module the game serves", async() => {
    await using folder = await TempFolder.create();
    const engine = "@acme/physics.jolt";
    await folder.installPhysics(engine, { module: "./dist/backend.js", label: "Jolt" }, "jolt");
    await using project = await GameProject.open({ engine, root: folder.path });
    await using server = await servePlayPage(project);

    const page = await server.fetch("/play/", {
      headers: {
        cookie: kSessionCookie
      }
    });

    const { imports } = PlayerPage.parse(await page.text());
    const { type, bytes } = await project.game
      .playable(gameAccount("player"))
      .physicsModule();
    assert.equal(imports[physicsImport(engine)], "../api/game/physics/backend.js");
    assert.equal(type, "text/javascript");
    assert.equal(new TextDecoder().decode(bytes), "jolt");
  });

  test("answers a page it cannot read with a 500 that names no internals", async() => {
    await using project = await GameProject.open();
    await using server = await servePlayPage(
      project,
      () => Promise.reject(new Error("ENOENT: D:/studio/play/index.html"))
    );

    const response = await server.fetch("/play/");

    assert.equal(response.status, 500);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.doesNotMatch(await response.text(), /ENOENT/);
  });
});
