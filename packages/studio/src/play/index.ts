// Import Third-party Dependencies
import contributions from "virtual:jolly-pixel/contributions/runtime";
import type { AssetCatalog } from "@jolly-pixel/asset";
import { Systems } from "@jolly-pixel/ecs";
import { Runtime } from "@jolly-pixel/backend.three";
import { errorMessage } from "@jolly-pixel/utils";
import {
  GAME_MANIFEST_META,
  GAME_MODULES_DIR,
  GAME_URL_PATH
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  GameManifestClient,
  type Game
} from "./GameManifestClient.ts";
import {
  gameLoopOptions,
  warnOnceHalved
} from "./gameLoop.ts";
import { attachPhysics } from "./gamePhysics.ts";
import { awaitPlayWorker } from "./offline/registerPlayWorker.ts";
import { PlayerScenes } from "./PlayerScenes.ts";
import { playLogger } from "./playLogger.ts";
import {
  PLAY_PROFILE_PARAM,
  PLAY_STATS_PARAM
} from "./protocol.ts";
import {
  captureConsole,
  type CapturedConsole
} from "./report/consoleCapture.ts";
import { PlayReporter } from "./report/PlayReporter.ts";
import { errorTrace } from "./report/PlayTrace.ts";
import { ScriptSources } from "./report/ScriptSources.ts";
import { contributedRuntimePackages } from "./runtimeContributions.ts";

// CONSTANTS
const kCanvas = "#game-canvas";
const kStartParam = "start";
const kLoggedErrors = new WeakSet<object>();
const kStudioRoot = new URL("../", document.baseURI);
const kParams = new URLSearchParams(location.search);
const kStart = kParams.get(kStartParam) ?? "";

let catalog: AssetCatalog | null = null;

function postToStudio(
  message: unknown
): void {
  const opener: WindowProxy | null = window.opener;
  opener?.postMessage(message, location.origin);
}

const reporter = new PlayReporter({
  post: postToStudio,
  sources: new ScriptSources({
    modules: new URL(`.${GAME_URL_PATH}${GAME_MODULES_DIR}/`, kStudioRoot),
    scriptId: (path) => catalog?.findByPath(path)?.id.value
  })
});

const engineConsole = reportToStudio();

const logger = playLogger({
  search: location.search,
  adapter: engineConsole,
  logged: (report, cause) => {
    if (isObject(cause)) {
      kLoggedErrors.add(cause);
    }
    reporter.report(report);
  }
});

function report(
  error: unknown
): void {
  const message = errorMessage(error);
  const failure = document.querySelector<HTMLElement>("#play-error");
  if (failure !== null) {
    failure.textContent = message;
    failure.hidden = false;
  }
  if (isObject(error) && kLoggedErrors.has(error)) {
    return;
  }

  engineConsole.error("[play]", error);
  reporter.report({
    level: "error",
    source: "uncaught",
    message,
    trace: errorTrace(error)
  });
}

function reportToStudio(): CapturedConsole {
  if (window.opener === null) {
    return console;
  }

  reporter.started(kStart);

  return captureConsole(console, (call) => reporter.report({
    ...call,
    source: "console"
  })).original;
}

function isObject(
  value: unknown
): value is object {
  return typeof value === "object" && value !== null;
}

async function loadGame(): Promise<Game> {
  if (document.querySelector(`meta[name="${GAME_MANIFEST_META}"]`) !== null) {
    return new GameManifestClient({
      url: new URL("./", document.baseURI)
    }).loadExported();
  }

  if (kStart === "") {
    throw new Error("No scene to play: press Play in the studio.");
  }

  return new GameManifestClient({
    url: new URL(`.${GAME_URL_PATH}`, kStudioRoot)
  }).load(kStart);
}

async function play(): Promise<void> {
  await awaitPlayWorker(location);
  const game = await loadGame();
  catalog = game.catalog;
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
      webgpu: {
        trackTimestamp: kParams.has(PLAY_PROFILE_PARAM) || kParams.has("gpu-time")
      }
    },
    includePerformanceStats: kParams.has(PLAY_STATS_PARAM),
    logger
  });
  warnOnceHalved(runtime.governor, (message) => logger.warn(message));
  if (kParams.has(PLAY_PROFILE_PARAM) && window.opener !== null) {
    const { PlayStatsStream } = await import("./report/PlayStatsStream.ts");
    new PlayStatsStream({
      stats: runtime.stats,
      captures: runtime.captures,
      studio: window.opener,
      post: postToStudio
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

window.addEventListener("error", (event) => report(event.error ?? event.message));
window.addEventListener("unhandledrejection", (event) => report(event.reason));
play().catch(report);
