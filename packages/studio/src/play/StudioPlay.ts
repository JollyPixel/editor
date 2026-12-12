// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import {
  forwardPlayShortcut,
  type PlayScope,
  type ProfileCaptureRequest
} from "@jolly-pixel/editor.host";
import {
  CaptureRecorder,
  type CaptureJSON
} from "@jolly-pixel/profiler";
import { PLAY_PAGE_DIR, SCENE_KIND } from "@jolly-pixel/server";
import { withTimeout } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { PlayLog } from "./PlayLog.ts";
import { PlayStats } from "./PlayStats.ts";
import {
  PLAY_LOGS,
  PLAY_PROFILE_PARAM,
  PLAY_RECORDING,
  PLAY_START,
  PLAY_STATS,
  PLAY_STATS_PARAM,
  PLAY_WINDOW,
  parsePlayMessage,
  type PlayControl
} from "./protocol.ts";
import {
  GAME_CHANGE,
  type StudioProjectSettings
} from "../project/StudioProjectSettings.ts";
import type { StudioCatalog } from "../catalog/StudioCatalog.ts";

// CONSTANTS
export const PLAY_CHANGE = "play-change";
export const PLAY_LAUNCH = "play-launch";

export type PlayProject = Pick<
  StudioProjectSettings,
  "game" | "addEventListener"
>;

export type PlayTarget = Pick<StudioPlayOptions, "project" | "query">;

export interface PlayLaunchOptions {
  /**
   * Streams the metrics of the game's runtime to `stats`.
   * @default false
   */
  profile?: boolean;
}

export interface StudioPlayOptions {
  catalog: Pick<StudioCatalog, "record">;
  project: PlayProject;
  /**
   * The asset of the active tab.
   */
  activeAsset: () => string | null;
  /**
   * Where the runs and messages of the game window go.
   */
  log: PlayLog;
  /**
   * Parameters added to the play page URL.
   */
  query?: Readonly<Record<string, string>>;
  /**
   * Read on each Play: `true` shows the performance HUD in the game window.
   * @default never
   */
  stats?: () => boolean;
  /**
   * @default document.baseURI
   */
  baseUrl?: string;
  /**
   * @default window.open
   */
  open?: (url: URL, target: string) => Window | null;
}

export class StudioPlay extends EventTarget {
  readonly log: PlayLog;
  readonly stats = new PlayStats();
  readonly captures = new CaptureRecorder(this.stats);

  #options: StudioPlayOptions;
  #window: Window | null = null;
  #listening = new AbortController();
  #stopShortcut: () => void;

  constructor(
    options: StudioPlayOptions
  ) {
    super();
    this.#options = options;
    this.log = options.log;
    const { signal } = this.#listening;
    options.project.addEventListener(GAME_CHANGE, this.changed, { signal });
    this.#stopShortcut = forwardPlayShortcut((scope) => this.play(scope));
    const releaseSpans = this.stats.subscribeSpans((span) => this.captures.span(span));
    const releaseRecording = this.captures.subscribe((recording) => this.#tellGame(recording));
    const releaseActive = this.stats.subscribeActive((active) => {
      if (active && this.captures.recording) {
        this.#tellGame(true);
      }
    });
    signal.addEventListener("abort", () => {
      releaseSpans();
      releaseRecording();
      releaseActive();
    }, { once: true });
    window.addEventListener("message", (event) => {
      const game = this.#gameWindow(event);
      if (game === null) {
        return;
      }

      this.#window = game;
      const message = parsePlayMessage(event.data);
      if (message?.type === PLAY_START) {
        this.stats.reset();
        this.log.start(this.#sceneLabel(message.scene), message.time);
      }
      else if (message?.type === PLAY_LOGS) {
        this.log.append(message.entries);
      }
      else if (message?.type === PLAY_STATS) {
        this.stats.apply(message);
      }
    }, { signal });
  }

  get defaultScene(): AssetRecordData | null {
    return this.#scene(this.#options.project.game.start);
  }

  get currentScene(): AssetRecordData | null {
    return this.#scene(this.#options.activeAsset());
  }

  play(
    scope: PlayScope,
    options: PlayLaunchOptions = {}
  ): boolean {
    const scene = scope === "game" ?
      this.defaultScene ?? this.currentScene :
      this.currentScene;
    if (scene === null) {
      return false;
    }

    const url = new URL(
      `${PLAY_PAGE_DIR}/`,
      this.#options.baseUrl ?? document.baseURI
    );
    url.searchParams.set("start", scene.id);
    for (const [name, value] of Object.entries(this.#options.query ?? {})) {
      url.searchParams.set(name, value);
    }
    if (this.#options.stats?.() === true) {
      url.searchParams.set(PLAY_STATS_PARAM, "");
    }
    if (options.profile === true) {
      url.searchParams.set(PLAY_PROFILE_PARAM, "");
    }
    const open = this.#options.open ?? ((target, name) => window.open(target, name));
    this.#window = open(url, PLAY_WINDOW);
    if (this.#window !== null) {
      this.#window.focus();
      this.dispatchEvent(new Event(PLAY_LAUNCH));
    }

    return true;
  }

  async capture(
    request: ProfileCaptureRequest
  ): Promise<CaptureJSON> {
    if (!this.stats.active) {
      throw new Error("No game plays with the profiler: start \"Play with profiler\".");
    }

    const stop = new AbortController();
    try {
      const capture = await withTimeout(
        this.captures.record(() => this.stats.frames(request.frames), { signal: stop.signal }),
        request.timeoutMs,
        "The game stopped sending frames before its capture ended."
      );

      return capture.toJSON();
    }
    finally {
      stop.abort();
    }
  }

  readonly changed = (): void => {
    this.dispatchEvent(new Event(PLAY_CHANGE));
  };

  dispose(): void {
    this.captures.dispose();
    this.#stopShortcut();
    this.#listening.abort();
  }

  #tellGame(
    recording: boolean
  ): void {
    this.#window?.postMessage({
      type: PLAY_RECORDING,
      recording
    } satisfies PlayControl, location.origin);
  }

  #gameWindow(
    event: MessageEvent
  ): Window | null {
    const { source } = event;
    if (source === null) {
      return null;
    }
    if (source === this.#window) {
      return this.#window;
    }

    return event.origin === location.origin &&
      "name" in source &&
      source.name === PLAY_WINDOW ?
      source :
      null;
  }

  #sceneLabel(
    assetId: string
  ): string {
    return this.#options.catalog.record(assetId)?.path ?? assetId;
  }

  #scene(
    assetId: string | null
  ): AssetRecordData | null {
    if (assetId === null) {
      return null;
    }

    const record = this.#options.catalog.record(assetId);

    return record?.kind === SCENE_KIND ? record : null;
  }
}
