// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  svg,
  type PropertyValues,
  type SVGTemplateResult,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  state
} from "lit/decorators.js";
import type {
  Capture,
  StatsFrame
} from "@jolly-pixel/profiler";
import { formatMilliseconds } from "@jolly-pixel/utils";

// Import Internal Dependencies
import {
  frameLanes,
  slowestFrame,
  type TimelineBox,
  type TimelineLane
} from "./timelineLayout.ts";

// CONSTANTS
const kStripHeight = 40;
const kDefaultBudget = 1000 / 60;

@customElement("jolly-capture-timeline")
export class CaptureTimelineElement extends LitElement {
  static override styles = css`
    :host {
      display: block;
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      font-family: var(--jolly-font-family, ui-monospace, monospace);
      font-size: var(--jolly-font-size, 11px);
    }

    :host([hidden]) {
      display: none;
    }

    .content {
      display: grid;
      gap: var(--jolly-space-1, 4px);
      padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
    }

    .header,
    .empty {
      margin: 0;
      color: var(--jolly-text-muted);
      font-variant-numeric: var(--jolly-font-numeric, tabular-nums);
    }

    .strip {
      display: block;
      width: 100%;
      height: 40px;
      border-radius: var(--jolly-radius-sm, 2px);
      background: var(--jolly-control-bg);
      cursor: pointer;
    }

    .strip:focus-visible {
      outline: 2px solid var(--jolly-focus-ring, var(--jolly-accent-fill));
      outline-offset: 1px;
    }

    .strip rect {
      fill: var(--jolly-text-muted);
    }

    .strip rect.over {
      fill: var(--jolly-warning, #d97706);
    }

    .strip rect.selected {
      fill: var(--jolly-accent-fill);
    }

    .strip line {
      stroke: var(--jolly-text-muted);
      stroke-dasharray: 2 2;
      vector-effect: non-scaling-stroke;
    }

    .lane {
      display: grid;
      grid-template-columns: 88px 1fr;
      gap: var(--jolly-space-2, 8px);
      align-items: start;
    }

    .track {
      overflow: hidden;
      color: var(--jolly-text-muted);
      line-height: var(--jolly-row-height, 20px);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .boxes {
      position: relative;
    }

    .box {
      position: absolute;
      box-sizing: border-box;
      height: calc(var(--jolly-row-height, 20px) - 2px);
      overflow: hidden;
      padding-inline: 2px;
      border-radius: var(--jolly-radius-sm, 2px);
      background: color-mix(in oklab, var(--jolly-accent-fill) 35%, var(--jolly-control-bg));
      color: var(--jolly-text);
      line-height: calc(var(--jolly-row-height, 20px) - 2px);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;

  @property({ attribute: false })
  declare capture: Capture | null;

  @property({ type: Number })
  declare budget: number;

  @state()
  declare selected: number;

  constructor() {
    super();

    this.capture = null;
    this.budget = kDefaultBudget;
    this.selected = -1;
  }

  get frames(): readonly StatsFrame[] {
    return this.capture?.frames ?? [];
  }

  select(
    index: number
  ): void {
    if (this.frames.length > 0) {
      this.selected = Math.min(this.frames.length - 1, Math.max(0, index));
    }
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("capture")) {
      this.selected = slowestFrame(this.frames);
    }
  }

  override render(): TemplateResult {
    const { capture } = this;
    if (capture === null) {
      return html`
        <div class="content">
          <p class="empty" part="empty">Record a capture to see its frames.</p>
        </div>
      `;
    }

    const frame = capture.frames[this.selected];
    if (frame === undefined) {
      return html`<div class="content"><p class="empty" part="empty">This capture has no frames.</p></div>`;
    }

    return html`
      <div class="content">
        <p class="header" part="header">
          Frame ${this.selected + 1} of ${capture.frames.length} · ${formatMilliseconds(frame.duration)}
        </p>
        ${this.#renderStrip()}
        ${frameLanes(capture, frame).map((lane) => this.#renderLane(lane))}
      </div>
    `;
  }

  #renderStrip(): TemplateResult {
    const { frames } = this;
    const highest = Math.max(this.budget, ...frames.map((frame) => frame.duration));
    const budgetY = kStripHeight - ((this.budget / highest) * kStripHeight);

    return html`
      <svg
        class="strip"
        part="strip"
        role="slider"
        tabindex="0"
        aria-label="Frame"
        aria-valuemin="1"
        aria-valuemax=${frames.length}
        aria-valuenow=${this.selected + 1}
        viewBox="0 0 ${frames.length} ${kStripHeight}"
        preserveAspectRatio="none"
        @click=${this.#onStripClick}
        @keydown=${this.#onStripKey}
      >
        ${frames.map((frame, index) => this.#renderBar(frame, index, highest))}
        <line x1="0" x2=${frames.length} y1=${budgetY} y2=${budgetY}></line>
      </svg>
    `;
  }

  #renderBar(
    frame: StatsFrame,
    index: number,
    highest: number
  ): SVGTemplateResult {
    const height = Math.max(1, (frame.duration / highest) * kStripHeight);
    const classes = [
      frame.duration > this.budget ? "over" : "",
      index === this.selected ? "selected" : ""
    ].filter(Boolean).join(" ");

    return svg`<rect
      class=${classes || nothing}
      x=${index + 0.1}
      y=${kStripHeight - height}
      width="0.8"
      height=${height}
    ></rect>`;
  }

  #renderLane(
    lane: TimelineLane
  ): TemplateResult {
    return html`
      <div class="lane" part="lane" data-track=${lane.track}>
        <span class="track" title=${lane.track}>${lane.track}</span>
        <div class="boxes" style="height: calc(var(--jolly-row-height, 20px) * ${lane.rows})">
          ${lane.boxes.map((box) => this.#renderBox(box))}
        </div>
      </div>
    `;
  }

  #renderBox(
    box: TimelineBox
  ): TemplateResult {
    const { span } = box;
    const title = `${span.name} · ${formatMilliseconds(span.duration)}${describeArgs(span.args)}`;
    const left = (box.left * 100).toFixed(2);
    const width = (box.width * 100).toFixed(2);
    const top = `calc(var(--jolly-row-height, 20px) * ${box.depth})`;

    return html`
      <span
        class="box"
        part="box"
        title=${title}
        style="left: ${left}%; width: max(2px, ${width}%); top: ${top}"
      >${span.name}</span>
    `;
  }

  readonly #onStripClick = (event: MouseEvent): void => {
    const strip = event.currentTarget;
    if (!(strip instanceof Element)) {
      return;
    }

    const bounds = strip.getBoundingClientRect();
    if (bounds.width > 0) {
      this.select(Math.floor(((event.clientX - bounds.left) / bounds.width) * this.frames.length));
    }
  };

  readonly #onStripKey = (event: KeyboardEvent): void => {
    const moves: Record<string, number> = {
      ArrowLeft: this.selected - 1,
      ArrowRight: this.selected + 1,
      Home: 0,
      End: this.frames.length - 1
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      this.select(target);
    }
  };
}

function describeArgs(
  args: Readonly<Record<string, number | string>> | undefined
): string {
  if (args === undefined) {
    return "";
  }

  return Object.entries(args)
    .filter(([, value]) => value !== "")
    .map(([key, value]) => `\n${key}: ${typeof value === "number" ? formatMilliseconds(value) : value}`)
    .join("");
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-capture-timeline": CaptureTimelineElement;
  }
}
