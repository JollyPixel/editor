// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import {
  SearchQuery,
  SubscriptionController,
  type IconName
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/search";

// Import Internal Dependencies
import { cardStyles } from "../cardStyles.ts";
import { assetOpenEvent } from "../assets/assetOpen.ts";
import "./PlayProfiler.ts";
import type { PlayProfilerSource } from "./PlayProfiler.ts";
import {
  PLAY_LOG_CHANGE,
  type PlayEntryRow,
  type PlayLog,
  type PlayLogRow,
  type PlayRunRow
} from "../../play/PlayLog.ts";
import type {
  PlayFrame,
  PlayLogLevel
} from "../../play/protocol.ts";

// CONSTANTS
const kTime = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3,
  hour12: false
});
const kBottomSlack = 8;

interface LevelFilter {
  readonly label: string;
  readonly icon: IconName;
  readonly levels: readonly PlayLogLevel[];
}

const kFilters: readonly LevelFilter[] = [
  {
    label: "Errors",
    icon: "error",
    levels: ["error"]
  },
  {
    label: "Warnings",
    icon: "warning",
    levels: ["warn"]
  },
  {
    label: "Logs",
    icon: "info",
    levels: ["log", "info"]
  },
  {
    label: "Debug",
    icon: "bug",
    levels: ["debug"]
  }
];
const kLevelIcons: Readonly<Record<PlayLogLevel, IconName | null>> = {
  error: "error",
  warn: "warning",
  info: "info",
  log: null,
  debug: null
};

@customElement("studio-debug")
export class StudioDebug extends LitElement {
  static override styles = [cardStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-2);
      width: 100%;
      height: 100%;
    }

    :host([hidden]) {
      display: none;
    }

    section.card {
      flex: 1 1 auto;
    }

    studio-play-profiler {
      flex: 0 0 260px;
    }

    .card-head {
      flex-wrap: wrap;
      padding-block: var(--jolly-space-1);
    }

    jolly-search {
      flex: 1 1 16ch;
      max-width: 40ch;
    }

    .spacer {
      flex: 1 1 auto;
    }

    .card-body {
      padding: 0;
    }

    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .row {
      display: grid;
      grid-template-columns: 16px auto minmax(0, 1fr) auto;
      align-items: start;
      gap: var(--jolly-space-2);
      padding: var(--jolly-space-1) var(--jolly-space-3);
      border-bottom: 1px solid var(--jolly-border);
    }

    .row.warn {
      background: color-mix(in srgb, var(--jolly-warning) 12%, transparent);
    }

    .row.error {
      background: color-mix(in srgb, var(--jolly-danger) 12%, transparent);
    }

    .row.debug {
      color: var(--jolly-text-muted);
    }

    .row > jolly-icon {
      margin-top: 2px;

      --jolly-icon-size: 14px;
    }

    time {
      color: var(--jolly-text-muted);
      font-variant-numeric: tabular-nums;
    }

    .message {
      min-width: 0;
    }

    .text {
      margin: 0;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }

    .namespace,
    .count {
      margin-inline-end: var(--jolly-space-1);
      padding: 0 var(--jolly-space-1);
      border-radius: var(--studio-radius);
      background: var(--jolly-control-bg);
      color: var(--jolly-text-muted);
      font-size: 0.85em;
    }

    .aside {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-1);
    }

    .frame-link {
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-decoration: underline;
      text-decoration-color: var(--jolly-text-muted);
      cursor: pointer;
    }

    .frame-link:hover,
    .frame-link:focus-visible {
      text-decoration-color: currentcolor;
    }

    details {
      margin-top: var(--jolly-space-1);
      color: var(--jolly-text-muted);
    }

    summary {
      cursor: pointer;
    }

    details ol {
      padding-inline-start: var(--jolly-space-3);
    }

    .frame {
      overflow-wrap: anywhere;
    }

    .frame.script {
      color: var(--jolly-text);
    }

    .run {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-2);
      padding: var(--jolly-space-1) var(--jolly-space-3);
      border-bottom: 1px solid var(--jolly-border-strong);
      background: var(--jolly-control-bg-muted);
      font-weight: 600;

      --jolly-icon-size: 14px;
    }

    .run time {
      font-weight: 400;
    }

    .empty {
      margin: 0;
      padding: var(--jolly-space-3);
      color: var(--jolly-text-muted);
    }
  `];

  @state()
  declare _query: SearchQuery;

  @state()
  declare _hidden: ReadonlySet<PlayLogLevel>;

  @query(".card-body")
  declare _body: HTMLElement | null;

  #log = new SubscriptionController<PlayLog>(this, (log) => {
    const changed = (): void => this.requestUpdate();
    log.addEventListener(PLAY_LOG_CHANGE, changed);

    return [
      () => log.removeEventListener(PLAY_LOG_CHANGE, changed)
    ];
  });
  #profiler = new SubscriptionController<PlayProfilerSource>(this, ({ stats }) => [
    stats.subscribeActive(() => this.requestUpdate())
  ]);
  #following = true;

  constructor() {
    super();
    this._query = SearchQuery.EMPTY;
    this._hidden = new Set();
  }

  set log(
    log: PlayLog
  ) {
    this.#log.attach(log);
  }

  get log(): PlayLog | null {
    return this.#log.current;
  }

  set profiler(
    profiler: PlayProfilerSource
  ) {
    this.#profiler.attach(profiler);
  }

  get profiler(): PlayProfilerSource | null {
    return this.#profiler.current;
  }

  protected override willUpdate(): void {
    const body = this._body;
    this.#following = body === null ||
      body.scrollHeight - body.scrollTop - body.clientHeight <= kBottomSlack;
  }

  protected override updated(): void {
    const body = this._body;
    if (this.#following && body !== null) {
      body.scrollTop = body.scrollHeight;
    }
  }

  override render(): TemplateResult {
    const log = this.#log.current;
    const counts = log?.counts();
    const profiler = this.#profiler.current;

    return html`
      ${profiler?.stats.active ?
        html`<studio-play-profiler .play=${profiler}></studio-play-profiler>` :
        nothing}
      <section class="card" aria-label="Debug">
        <div class="card-head">
          <jolly-search
            placeholder="Filter messages"
            label="Filter messages"
            @jolly-input=${this.#onFilter}
          ></jolly-search>
          ${kFilters.map((filter) => html`
            <jolly-button
              icon=${filter.icon}
              .pressed=${!filter.levels.some((level) => this._hidden.has(level))}
              @click=${() => this.#toggle(filter)}
            >${filter.label} ${filter.levels.reduce(
              (total, level) => total + (counts?.[level] ?? 0),
              0
            )}</jolly-button>
          `)}
          <span class="spacer"></span>
          <jolly-button
            icon="trash"
            ?disabled=${log === null || log.rows.length === 0}
            @click=${() => log?.clear()}
          >Clear</jolly-button>
        </div>
        <div class="card-body">${this.#body(log?.rows ?? [])}</div>
      </section>
    `;
  }

  #body(
    rows: readonly PlayLogRow[]
  ): TemplateResult {
    if (rows.length === 0) {
      return html`
        <p class="empty">Press Play: the console messages and errors of the game show here.</p>
      `;
    }

    const shown = rows.filter((row) => this.#shows(row));
    if (shown.length === 0) {
      return html`<p class="empty">No message matches the filters.</p>`;
    }

    return html`
      <ol role="log" aria-live="off">
        ${repeat(shown, (row) => row.id, (row) => (row.kind === "run" ?
          this.#run(row) :
          this.#entry(row)))}
      </ol>
    `;
  }

  #shows(
    row: PlayLogRow
  ): boolean {
    if (row.kind === "run") {
      return true;
    }

    const { entry } = row;

    return !this._hidden.has(entry.level) &&
      (this._query.matches(entry.message) || this._query.matches(entry.namespace));
  }

  #run(
    row: PlayRunRow
  ): TemplateResult {
    return html`
      <li class="run">
        <jolly-icon name="play"></jolly-icon>
        <span>${row.scene}</span>
        <time datetime=${new Date(row.time).toISOString()}>${kTime.format(row.time)}</time>
      </li>
    `;
  }

  #entry(
    row: PlayEntryRow
  ): TemplateResult {
    const { entry, count } = row;
    const icon = kLevelIcons[entry.level];
    const location = entry.frames.find((frame) => frame.script !== null);

    return html`
      <li class="row ${entry.level}" data-source=${entry.source}>
        ${icon === null ? html`<span></span>` : html`<jolly-icon name=${icon}></jolly-icon>`}
        <time datetime=${new Date(entry.time).toISOString()}>${kTime.format(entry.time)}</time>
        <div class="message">
          <p class="text">${entry.namespace === "" ?
            nothing :
            html`<span class="namespace">${entry.namespace}</span>`}${entry.message}</p>
          ${entry.level === "error" && entry.frames.length > 0 ?
            html`
              <details>
                <summary>Stack</summary>
                <ol>${entry.frames.map((frame) => this.#frame(frame))}</ol>
              </details>
            ` :
            nothing}
        </div>
        <span class="aside">
          ${count > 1 ? html`<span class="count">×${count}</span>` : nothing}
          ${location === undefined ? nothing : this.#frameLink(location)}
        </span>
      </li>
    `;
  }

  #frame(
    frame: PlayFrame
  ): TemplateResult {
    const call = frame.call === "" ? nothing : html`${frame.call} `;

    return html`
      <li class="frame ${frame.script === null ? "" : "script"}">
        at ${call}${frame.script === null ?
          `${frame.file}:${frame.line}:${frame.column}` :
          this.#frameLink(frame)}
      </li>
    `;
  }

  #frameLink(
    frame: PlayFrame
  ): TemplateResult {
    const place = `${frame.file}:${frame.line}:${frame.column}`;

    return html`
      <button
        class="frame-link"
        type="button"
        title=${`Open ${place}`}
        @click=${() => this.#open(frame)}
      >${place}</button>
    `;
  }

  #open(
    frame: PlayFrame
  ): void {
    if (frame.script !== null) {
      this.dispatchEvent(assetOpenEvent(frame.script, {
        reveal: `${frame.line}:${frame.column}`
      }));
    }
  }

  #toggle(
    filter: LevelFilter
  ): void {
    const hidden = new Set(this._hidden);
    const shown = !filter.levels.some((level) => hidden.has(level));
    for (const level of filter.levels) {
      if (shown) {
        hidden.add(level);
      }
      else {
        hidden.delete(level);
      }
    }
    this._hidden = hidden;
  }

  readonly #onFilter = (
    event: CustomEvent<{ value: string; }>
  ): void => {
    this._query = new SearchQuery(event.detail.value);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-debug": StudioDebug;
  }
}
