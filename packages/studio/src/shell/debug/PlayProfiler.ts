// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  type TemplateResult
} from "lit";
import { customElement } from "lit/decorators.js";
import type { CaptureRecorder } from "@jolly-pixel/profiler";
import {
  SubscriptionController,
  downloadCaptureTrace
} from "@jolly-pixel/ui";
import {
  formatClock,
  formatCount
} from "@jolly-pixel/utils";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/stats-board";

// Import Internal Dependencies
import { cardStyles } from "../cardStyles.ts";
import type { PlayStats } from "../../play/PlayStats.ts";

export interface PlayProfilerSource {
  readonly stats: PlayStats;
  readonly captures: CaptureRecorder;
}

@customElement("studio-play-profiler")
export class PlayProfiler extends LitElement {
  static override styles = [cardStyles, css`
    :host {
      display: flex;
      min-height: 0;
    }

    :host([hidden]) {
      display: none;
    }

    section.card {
      flex: 1 1 auto;
    }

    .status {
      color: var(--jolly-text-muted);
      font-variant-numeric: tabular-nums;
    }

    .card-body {
      display: flex;
      padding: 0;
    }
  `];

  #source = new SubscriptionController<PlayProfilerSource>(this, ({ stats, captures }) => [
    captures.subscribe(() => this.requestUpdate()),
    stats.subscribe(() => {
      if (captures.recording) {
        this.requestUpdate();
      }
    })
  ]);

  set play(
    play: PlayProfilerSource
  ) {
    this.#source.attach(play);
  }

  get play(): PlayProfilerSource | null {
    return this.#source.current;
  }

  override render(): TemplateResult {
    const source = this.#source.current;
    const captures = source?.captures;
    const active = captures?.recording ?? false;

    return html`
      <section class="card" aria-label="Profiler">
        <div class="card-head">
          <h2 class="card-title">Profiler</h2>
          <span class="status" role="status" ?hidden=${!active}>
            ${active && captures !== undefined ?
              `${formatClock(captures.elapsed)} · ${formatCount(captures.sampleCount, "sample")}` :
              ""}
          </span>
          <jolly-button
            data-action="record"
            icon=${active ? "stop" : "record"}
            .pressed=${active}
            title=${active ?
              "Stop recording and export the capture" :
              "Record the game's metrics until stopped"}
            ?disabled=${captures === undefined}
            @click=${this.#toggle}
          >${active ? "Stop" : "Record"}</jolly-button>
        </div>
        <div class="card-body">
          <jolly-stats-board .recorder=${source?.stats ?? null}></jolly-stats-board>
        </div>
      </section>
    `;
  }

  readonly #toggle = (): void => {
    const captures = this.#source.current?.captures;
    if (captures === undefined) {
      return;
    }

    if (captures.recording) {
      downloadCaptureTrace(captures.stop(), {
        processName: "JollyPixel game",
        filePrefix: "game-profile"
      });
    }
    else {
      captures.start();
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-play-profiler": PlayProfiler;
  }
}
