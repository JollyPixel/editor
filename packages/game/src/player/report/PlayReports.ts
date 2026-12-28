// Import Third-party Dependencies
import type { AssetCatalog } from "@jolly-pixel/asset";
import type { Systems } from "@jolly-pixel/ecs";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { PlayLaunch } from "../../window/PlayLaunch.ts";
import type { StudioWindow } from "../../window/StudioWindow.ts";
import {
  captureConsole,
  type CapturedConsole
} from "./consoleCapture.ts";
import { playLogger } from "./playLogger.ts";
import { PlayReporter } from "./PlayReporter.ts";
import { errorTrace } from "./PlayTrace.ts";
import {
  ScriptSources,
  type ScriptSourcesOptions
} from "./ScriptSources.ts";

export interface PlayReportsOptions extends Pick<ScriptSourcesOptions, "game" | "fetch"> {
  launch: PlayLaunch;
  /**
   * The window reports are posted to, `null` when no studio opened the game.
   */
  studio: StudioWindow | null;
  /**
   * Captured while a studio listens.
   */
  console: CapturedConsole;
}

export class PlayReports {
  readonly logger: Systems.Logger;

  #catalog: AssetCatalog | null = null;
  #console: CapturedConsole;
  #reporter: PlayReporter | null = null;
  #logged = new WeakSet<object>();

  constructor(
    options: PlayReportsOptions
  ) {
    const { launch, studio, game, fetch } = options;
    this.#console = options.console;
    if (studio !== null) {
      const reporter = new PlayReporter({
        studio,
        sources: new ScriptSources({
          game,
          scriptId: (path) => this.#catalog?.findByPath(path)?.id.value,
          fetch
        })
      });
      reporter.started(launch.start ?? "");
      this.#console = captureConsole(options.console, (call) => reporter.report({
        ...call,
        source: "console"
      })).original;
      this.#reporter = reporter;
    }
    this.logger = playLogger({
      debug: launch.debug,
      adapter: this.#console,
      logged: (report, cause) => {
        if (typeof cause === "object" && cause !== null) {
          this.#logged.add(cause);
        }
        this.#reporter?.report(report);
      }
    });
  }

  loaded(
    catalog: AssetCatalog
  ): void {
    this.#catalog = catalog;
  }

  failed(
    error: unknown
  ): void {
    if (typeof error === "object" && error !== null && this.#logged.has(error)) {
      return;
    }

    this.#console.error("[play]", error);
    this.#reporter?.report({
      level: "error",
      source: "uncaught",
      message: errorMessage(error),
      trace: errorTrace(error)
    });
  }
}
