// Import Third-party Dependencies
import { documentThemeMode } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/scope";
import "@jolly-pixel/ui/elements/stats";
import type { StatsRecorder } from "@jolly-pixel/profiler";
import type {
  FrameCadence,
  FrameCadenceChange,
  GameLoop
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import type { ProfilerDrawerOptions } from "./ProfilerDrawer.ts";
import type {
  MountedOverlay,
  OverlayLayer
} from "../overlay/OverlayLayer.ts";
import type { OverlayPosition } from "../overlay/resolveOverlayAnchor.ts";

// CONSTANTS
const kStatsWidth = 112;
const kStatsHeight = 56;
const kDefaultStatsPosition = "top-left";
const kDefaultStatsInset = 8;
const kIdleTitle = "Rendering paused until something changes";
const kOverloadedTitle = "Frames take longer to draw than the display refresh";

export type PerformanceStatsPosition = OverlayPosition;

export interface PerformanceStatsHost {
  readonly recorder: StatsRecorder;
  readonly overlay: OverlayLayer;
  readonly loop: GameLoop;
  readonly cadence: Pick<FrameCadence, "state" | "subscribe">;
}

export interface PerformanceStatsPlacement {
  position?: PerformanceStatsPosition;
  inset?: number;
}

export type PerformanceStatsOption = true | PerformanceStatsPlacement & {
  mount?: boolean;
  profiler?: boolean | ProfilerDrawerOptions;
};

export class PerformanceStatsHud {
  #host: PerformanceStatsHost;
  #frame: HTMLElement;
  #badge: HTMLElement;
  #cadence: FrameCadenceChange | null = null;
  #mounted: MountedOverlay;
  #unsubscribers: Array<() => void>;

  constructor(
    host: PerformanceStatsHost,
    placement: PerformanceStatsPlacement = {}
  ) {
    this.#host = host;
    const document = host.overlay.element.ownerDocument;

    const stats = document.createElement("jolly-stats");
    stats.recorder = host.recorder;
    stats.style.width = "100%";
    stats.style.height = "100%";

    this.#badge = document.createElement("span");
    this.#badge.textContent = "IDLE";
    this.#badge.title = kIdleTitle;
    Object.assign(this.#badge.style, {
      position: "absolute",
      right: "4px",
      bottom: "4px",
      padding: "0 4px",
      borderRadius: "var(--jolly-radius-sm, 3px)",
      font: "bold 9px/14px Helvetica, Arial, sans-serif",
      letterSpacing: "0.04em",
      color: "var(--jolly-text-muted, rgb(160 160 160))",
      background: "var(--jolly-surface-raised, rgb(32 32 32 / 0.85))",
      pointerEvents: "none"
    });

    const frame = document.createElement("div");
    this.#frame = frame;
    Object.assign(frame.style, {
      position: "relative",
      boxSizing: "border-box",
      width: `${kStatsWidth}px`,
      height: `${kStatsHeight}px`,
      overflow: "hidden",
      borderRadius: "var(--jolly-radius-md, 6px)",
      background: "var(--jolly-surface-raised, rgb(128 128 128 / 0.15))",
      boxShadow: "var(--jolly-shadow-floating, 0 4px 16px rgb(0 0 0 / 30%))"
    });
    frame.append(stats, this.#badge);

    const scope = document.createElement("jolly-scope");
    scope.style.display = "contents";
    const theme = documentThemeMode();
    if (theme !== null) {
      scope.setAttribute("theme", theme);
    }
    scope.append(frame);

    this.#showBadge();
    this.#unsubscribers = [
      host.loop.subscribe("start", this.#showBadge),
      host.loop.subscribe("stop", this.#showBadge),
      host.loop.subscribe("sleep", this.#showBadge),
      host.loop.subscribe("wake", this.#showBadge),
      host.cadence.subscribe("change", (change) => {
        this.#cadence = change;
        this.#showBadge();
      })
    ];
    this.#mounted = host.overlay.mount(scope, {
      position: placement.position ?? kDefaultStatsPosition,
      inset: placement.inset ?? kDefaultStatsInset,
      interactive: true
    });
  }

  get hidden(): boolean {
    return this.#frame.hidden !== false;
  }

  set hidden(
    value: boolean
  ) {
    this.#frame.hidden = value;
  }

  dispose(): void {
    for (const unsubscribe of this.#unsubscribers.splice(0)) {
      unsubscribe();
    }
    this.#mounted.dispose();
  }

  readonly #showBadge = (): void => {
    const badge = this.#badge;
    const cadence = this.#cadence;
    if (this.#host.loop.sleeping) {
      badge.textContent = "IDLE";
      badge.title = kIdleTitle;
      badge.hidden = false;
    }
    else if (cadence === null || cadence.state === "display") {
      badge.hidden = true;
    }
    else {
      badge.textContent = cadence.state.toUpperCase();
      badge.title = cadence.state === "throttled" ?
        throttledTitle(cadence) :
        kOverloadedTitle;
      badge.hidden = false;
    }
  };
}

function throttledTitle(
  change: FrameCadenceChange
): string {
  const refresh = Math.round(change.refreshFps);
  const display = Math.round(change.displayFps);

  return `Frames arrive at ${refresh} of ${display} fps: something outside ` +
    "the page slows them, such as a battery or energy saver";
}
