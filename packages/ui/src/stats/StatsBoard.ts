// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type PropertyValues,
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
  type MetricDefinition,
  type MetricGroup,
  type StatsRecorder,
  type StatsSnapshot
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import "../monitors/Graph.ts";

@customElement("jolly-stats-board")
export class StatsBoardElement extends LitElement {
  static override styles = css`
    :host {
      display: block;
      overflow: auto;
      font-family: var(--jolly-font-family, ui-monospace, monospace);
      font-size: var(--jolly-font-size, 11px);
    }

    section + section {
      margin-block-start: var(--jolly-space-2, 8px);
    }

    h3 {
      margin: 0 0 var(--jolly-space-1, 4px);
      color: var(--jolly-text-muted, inherit);
      font-size: inherit;
      font-weight: 600;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: var(--jolly-space-2, 8px);
    }
  `;

  @property({ attribute: false })
  declare recorder: StatsRecorder | null;

  @property({ attribute: false })
  declare filter: ((definition: MetricDefinition) => boolean) | undefined;

  #snapshot: StatsSnapshot = {};
  #groups: readonly MetricGroup[] = [];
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
      this.#groups = groupMetrics(recorder.definitions.filter(filter));
    }
  }

  override render(): TemplateResult | typeof nothing {
    const recorder = this.recorder;
    if (recorder === null) {
      return nothing;
    }

    return html`${repeat(
      this.#groups,
      (group) => group.title,
      (group) => this.#renderGroup(recorder, group)
    )}`;
  }

  #renderGroup(
    recorder: StatsRecorder,
    group: MetricGroup
  ): TemplateResult {
    return html`
      <section aria-label=${group.title ?? nothing}>
        ${group.title === null ? nothing : html`<h3>${group.title}</h3>`}
        <div class="grid">
          ${repeat(group.metrics, (metric) => metric.id, (metric) => html`
            <jolly-graph
              .label=${metric.label}
              .value=${this.#snapshot[metric.id] ?? 0}
              .history=${recorder.history(metric.id)}
              .min=${metric.min}
              .max=${metric.max}
              .format=${resolveMetricFormat(metric)}
            ></jolly-graph>
          `)}
        </div>
      </section>
    `;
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
