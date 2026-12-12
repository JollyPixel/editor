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
  property
} from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import {
  groupMetrics,
  resolveMetricFormat,
  resolveMetricRange,
  type MetricDefinition,
  type StatsRecorder,
  type StatsSnapshot
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  chartScale,
  layoutBoardGroup,
  sparklinePoints,
  type BoardChart,
  type BoardGroupLayout,
  type BoardRow
} from "./boardLayout.ts";
import "./Figure.ts";

// CONSTANTS
const kChartHeight = 100;
const kSparklineHeight = 20;
const kChartInk = "var(--jolly-accent-fill)";
const kSparklineInk = "var(--jolly-text-muted)";

@customElement("jolly-stats-board")
export class StatsBoardElement extends LitElement {
  static override styles = css`
    :host {
      display: block;
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      container-type: inline-size;
      font-family: var(--jolly-font-family, ui-monospace, monospace);
      font-size: var(--jolly-font-size, 11px);
    }

    .groups {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      align-items: start;
      gap: var(--jolly-space-2, 8px) var(--jolly-space-3, 12px);
      padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
    }

    @container (min-width: 480px) {
      .charted {
        grid-column: span 2;
      }
    }

    h3 {
      margin: 0 0 var(--jolly-space-1, 4px);
      color: var(--jolly-text-muted, inherit);
      font-size: inherit;
      font-weight: 600;
    }

    dl {
      margin: 0;
    }

    dd {
      margin: 0;
      font-variant-numeric: var(--jolly-font-numeric, tabular-nums);
    }

    .chart {
      position: relative;
      height: calc(var(--jolly-row-height, 20px) * 4);
      border-radius: var(--jolly-radius-sm, 2px);
      background: var(--jolly-control-bg);
    }

    .chart svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }

    polyline {
      fill: none;
      stroke-width: 1.5;
      vector-effect: non-scaling-stroke;
    }

    .guide {
      stroke: var(--jolly-text-muted);
      stroke-dasharray: 3 3;
      vector-effect: non-scaling-stroke;
    }

    .mark {
      position: absolute;
      inset-inline-end: var(--jolly-space-1, 4px);
      color: var(--jolly-text-muted);
      line-height: 1;
      pointer-events: none;
    }

    .mark.max {
      top: 2px;
    }

    .mark.guide-mark {
      top: calc((var(--offset) * 100%) - 1.1em);
    }

    .figures {
      display: flex;
      flex-wrap: wrap;
      gap: var(--jolly-space-1, 4px) var(--jolly-space-3, 12px);
      margin-block-start: var(--jolly-space-1, 4px);
    }

    .figures + .rows {
      margin-block-start: var(--jolly-space-1, 4px);
    }

    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--jolly-space-2, 8px);
      min-height: var(--jolly-row-height, 20px);
      border-block-end: 1px solid color-mix(in oklab, var(--jolly-text) 8%, transparent);
    }

    .row.trend {
      grid-template-columns: minmax(0, 1fr) 48px auto;
    }

    .row dt {
      overflow: hidden;
      color: var(--jolly-text-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .row dd:last-child {
      text-align: end;
      font-weight: 600;
    }

    .row svg {
      display: block;
      width: 48px;
      height: 12px;
    }
  `;

  @property({ attribute: false })
  declare recorder: StatsRecorder | null;

  @property({ attribute: false })
  declare filter: ((definition: MetricDefinition) => boolean) | undefined;

  #snapshot: StatsSnapshot = {};
  #groups: readonly BoardGroupLayout[] = [];
  #revision = -1;
  #unsubscribe: (() => void) | null = null;

  constructor() {
    super();

    this.recorder = null;
    this.filter = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#subscribe();
  }

  override disconnectedCallback(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    super.disconnectedCallback();
  }

  protected override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("recorder")) {
      this.#subscribe();
    }
    if (changed.has("recorder") || changed.has("filter")) {
      this.#revision = -1;
    }

    const recorder = this.recorder;
    if (recorder !== null && this.#revision !== recorder.revision) {
      this.#revision = recorder.revision;
      const filter = this.filter ?? (() => true);
      this.#groups = groupMetrics(recorder.definitions.filter(filter))
        .map(layoutBoardGroup);
    }
  }

  override render(): TemplateResult | typeof nothing {
    const recorder = this.recorder;
    if (recorder === null) {
      return nothing;
    }

    return html`
      <div class="groups">
        ${repeat(
          this.#groups,
          (group) => group.title,
          (group) => this.#renderGroup(recorder, group)
        )}
      </div>
    `;
  }

  #renderGroup(
    recorder: StatsRecorder,
    group: BoardGroupLayout
  ): TemplateResult {
    return html`
      <section
        class=${group.chart === null ? nothing : "charted"}
        aria-label=${group.title ?? nothing}
      >
        ${group.title === null ? nothing : html`<h3>${group.title}</h3>`}
        ${group.chart === null ? nothing : this.#renderChart(recorder, group.chart)}
        ${group.figures.length > 0 ? this.#renderFigures(group.figures) : nothing}
        ${group.rows.length > 0 ? this.#renderRows(recorder, group.rows) : nothing}
      </section>
    `;
  }

  #renderChart(
    recorder: StatsRecorder,
    chart: BoardChart
  ): TemplateResult {
    const series = chart.series.map((metric) => {
      return {
        metric,
        history: recorder.history(metric.id)
      };
    });
    const { max, guide } = chartScale(series);
    const guideY = guide === null ? 0 : guide.offset * kChartHeight;

    return html`
      <div class="chart">
        <svg
          viewBox="0 0 100 ${kChartHeight}"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          ${guide === null ?
            nothing :
            svg`<line class="guide" x1="0" x2="100" y1=${guideY} y2=${guideY}></line>`}
          ${series.map(({ metric, history }) => this.#renderLine(
            metric,
            sparklinePoints(history, 0, max, kChartHeight),
            kChartInk
          ))}
        </svg>
        <span class="mark max">${chart.format(max)}</span>
        ${guide === null ?
          nothing :
          html`<span
            class="mark guide-mark"
            style=${`--offset: ${guide.offset}`}
          >${chart.format(guide.value)}</span>`}
      </div>
    `;
  }

  #renderFigures(
    metrics: readonly MetricDefinition[]
  ): TemplateResult {
    return html`
      <div class="figures">
        ${repeat(metrics, (metric) => metric.id, (metric) => html`
          <jolly-figure
            data-metric=${metric.id}
            label=${metric.label}
            value=${this.#format(metric)}
            style=${metric.palette?.ink === undefined ?
              nothing :
              `--jolly-figure-ink: ${metric.palette.ink}`}
          ></jolly-figure>
        `)}
      </div>
    `;
  }

  #renderRows(
    recorder: StatsRecorder,
    rows: readonly BoardRow[]
  ): TemplateResult {
    return html`
      <dl class="rows">
        ${repeat(rows, ({ metric }) => metric.id, ({ metric, sparkline }) => html`
          <div class=${sparkline ? "row trend" : "row"} data-metric=${metric.id}>
            <dt title=${metric.label}>${metric.label}</dt>
            ${sparkline ? this.#renderSparkline(metric, recorder.history(metric.id)) : nothing}
            <dd>${this.#format(metric)}</dd>
          </div>
        `)}
      </dl>
    `;
  }

  #renderSparkline(
    metric: MetricDefinition,
    history: readonly number[]
  ): TemplateResult {
    const { min, max } = resolveMetricRange(metric, history);

    return html`
      <dd aria-hidden="true">
        <svg viewBox="0 0 100 ${kSparklineHeight}" preserveAspectRatio="none">
          ${this.#renderLine(
            metric,
            sparklinePoints(history, min, max, kSparklineHeight),
            kSparklineInk
          )}
        </svg>
      </dd>
    `;
  }

  #renderLine(
    metric: MetricDefinition,
    points: string,
    fallbackInk: string
  ): SVGTemplateResult {
    return svg`
      <polyline
        data-metric=${metric.id}
        points=${points}
        style=${`stroke: ${metric.palette?.ink ?? fallbackInk}`}
      ></polyline>
    `;
  }

  #format(
    metric: MetricDefinition
  ): string {
    return resolveMetricFormat(metric)(this.#snapshot[metric.id] ?? 0);
  }

  #subscribe(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    if (this.recorder === null || !this.isConnected) {
      return;
    }

    this.#snapshot = this.recorder.snapshot();
    this.#unsubscribe = this.recorder.subscribe((snapshot) => {
      this.#snapshot = snapshot;
      if (this.checkVisibility()) {
        this.requestUpdate();
      }
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-stats-board": StatsBoardElement;
  }
}
