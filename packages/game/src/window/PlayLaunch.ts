// Import Internal Dependencies
import { PLAY_PAGE_DIR } from "../play/playPage.ts";

// CONSTANTS
const kStartParam = "start";
const kOfflineParam = "offline";
const kStatsParam = "stats";
const kProfileParam = "profile";
const kGpuTimeParam = "gpu-time";
const kDebugParam = "debug";

export interface PlayLaunchOptions {
  /**
   * Asset ID of the scene to play, `null` for the project's default scene.
   */
  start: string | null;
  /**
   * Name of the offline project that answers the game's requests.
   * @default null
   */
  offline?: string | null;
  /**
   * Shows the performance HUD.
   * @default false
   */
  stats?: boolean;
  /**
   * Streams the runtime's metrics to the studio.
   * @default false
   */
  profile?: boolean;
  /**
   * Measures GPU time, as `profile` always does.
   * @default false
   */
  gpuTime?: boolean;
  /**
   * Logger namespaces to show, separated by commas; empty for all.
   * @default null
   */
  debug?: string | null;
}

export class PlayLaunch {
  static parse(
    url: string | URL
  ): PlayLaunch {
    const { searchParams } = new URL(url);

    return new PlayLaunch({
      start: searchParams.get(kStartParam),
      offline: searchParams.get(kOfflineParam),
      stats: searchParams.has(kStatsParam),
      profile: searchParams.has(kProfileParam),
      gpuTime: searchParams.has(kGpuTimeParam),
      debug: searchParams.get(kDebugParam)
    });
  }

  readonly start: string | null;
  readonly offline: string | null;
  readonly stats: boolean;
  readonly profile: boolean;
  readonly gpuTime: boolean;
  readonly debug: string | null;

  constructor(
    options: PlayLaunchOptions
  ) {
    const { start, offline = null, profile = false } = options;
    this.start = start === "" ? null : start;
    this.offline = offline === "" ? null : offline;
    this.stats = options.stats ?? false;
    this.profile = profile;
    this.gpuTime = profile || (options.gpuTime ?? false);
    this.debug = options.debug ?? null;
  }

  url(
    studioRoot: string | URL
  ): URL {
    const url = new URL(`${PLAY_PAGE_DIR}/`, studioRoot);
    for (const [name, value] of [
      [kStartParam, this.start],
      [kOfflineParam, this.offline],
      [kStatsParam, this.stats ? "" : null],
      [kProfileParam, this.profile ? "" : null],
      [kGpuTimeParam, this.gpuTime && !this.profile ? "" : null],
      [kDebugParam, this.debug]
    ] as const) {
      if (value !== null) {
        url.searchParams.set(name, value);
      }
    }

    return url;
  }
}
