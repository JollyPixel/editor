// Import Third-party Dependencies
import contributions from "virtual:jolly-pixel/contributions/runtime";
import { Systems } from "@jolly-pixel/ecs";
import { Runtime } from "@jolly-pixel/backend.three";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { awaitPlayWorker } from "../offline/registerPlayWorker.ts";
import { GAME_URL_PATH } from "../routes/gameRoutes.ts";
import { PlayLaunch } from "../window/PlayLaunch.ts";
import type { StudioWindow } from "../window/StudioWindow.ts";
import {
  GameManifestClient,
  type Game
} from "./GameManifestClient.ts";
import {
  gameLoopOptions,
  warnOnceHalved
} from "./gameLoop.ts";
import { attachPhysics } from "./gamePhysics.ts";
import { PlayerScenes } from "./PlayerScenes.ts";
import { PlayReports } from "./report/PlayReports.ts";
import { contributedRuntimePackages } from "./runtimeContributions.ts";

// CONSTANTS
const kCanvas = "#game-canvas";
const kGameUrl = new URL(`..${GAME_URL_PATH}`, document.baseURI);
const kLaunch = PlayLaunch.parse(location.href);
const kStudio: StudioWindow | null = import.meta.env.JOLLY_EXPORT === true ?
  null :
  window.opener;

const reports = new PlayReports({
  launch: kLaunch,
  studio: kStudio,
  console,
  game: kGameUrl
});

function fail(
  error: unknown
): void {
  const failure = document.querySelector<HTMLElement>("#play-error");
  if (failure !== null) {
    failure.textContent = errorMessage(error);
    failure.hidden = false;
  }
  reports.failed(error);
}

async function loadGame(): Promise<Game> {
  if (import.meta.env.JOLLY_EXPORT === true) {
    return new GameManifestClient({
      url: new URL("./", document.baseURI)
    }).loadExported();
  }

  await awaitPlayWorker(location);
  if (kLaunch.start === null) {
    throw new Error("No scene to play: press Play in the studio.");
  }

  return new GameManifestClient({
    url: kGameUrl
  }).load(kLaunch.start);
}

async function play(): Promise<void> {
  const { logger } = reports;
  const game = await loadGame();
  reports.loaded(game.catalog);
  const { components, loaders, usesPhysics } = Systems.contributedComponents(
    contributedRuntimePackages(contributions)
  );
  const runtime = await Runtime.create<Systems.WorldDefaultContext>(kCanvas, {
    assets: {
      catalog: game.catalog,
      loaders
    },
    context: {
      runtimeOptions: game.runtimeOptions
    },
    ...gameLoopOptions(game.loop),
    renderer: {
      gpuTime: kLaunch.gpuTime
    },
    includePerformanceStats: kLaunch.stats,
    logger
  });
  warnOnceHalved(runtime.governor, (message) => logger.warn(message));
  if (import.meta.env.JOLLY_EXPORT !== true && kLaunch.profile && kStudio !== null) {
    const { PlayStatsStream } = await import("./report/PlayStatsStream.ts");
    new PlayStatsStream({
      stats: runtime.stats,
      captures: runtime.captures,
      studio: kStudio
    });
  }
  runtime.manager.setURLModifier(game.resolveURL);
  const scenes = new PlayerScenes({
    files: runtime.world.assetCoordinator,
    catalog: game.catalog,
    components,
    physics: {
      uses: usesPhysics,
      attach: () => attachPhysics(runtime.world, game.physics)
    }
  });
  runtime.world.sceneManager.sceneSource = scenes;

  await runtime.load({
    scene: scenes.scene(game.start)
  });
}

window.addEventListener("error", (event) => fail(event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => fail(event.reason));
play().catch(fail);
