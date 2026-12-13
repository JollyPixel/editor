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
  property,
  query,
  state
} from "lit/decorators.js";
import { ref } from "lit/directives/ref.js";
import type { CatalogClient } from "@jolly-pixel/asset-server/client";
import "@jolly-pixel/ui/elements/avatar";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/select";
import "@jolly-pixel/ui/elements/message";
import {
  ACCOUNTS_CATEGORY,
  AUDIT_CATEGORIES,
  AUDIT_ROW_CATEGORIES,
  auditSpan,
  type AuditRow
} from "@jolly-pixel/server";

// Import Internal Dependencies
import type { StudioSignedIn } from "../../../accounts/StudioSignedIn.ts";
import type { AuditPages } from "../../../audit/AuditPages.ts";
import { RemoteStateController } from "../../RemoteStateController.ts";
import { AuditRowText } from "../../../audit/AuditRowText.ts";
import { auditDays } from "../../../audit/AuditDays.ts";
import {
  AUDIT_CATEGORY_LOOKS,
  auditCategoryStyles,
  auditToneStyle
} from "./auditCategories.ts";
import { auditOpenActions } from "./auditOpenActions.ts";
import "./AuditInspector.ts";

// CONSTANTS
const kAny = "";
const kTimeFormat = new Intl.DateTimeFormat(undefined, {
  timeStyle: "short"
});
const kKeySteps: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowUp: -1
};

@customElement("studio-audit-view")
export class AuditView extends LitElement {
  static override styles = [auditCategoryStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-3);
      container-type: inline-size;
    }

    .toolbar {
      position: sticky;
      top: calc(var(--jolly-space-3) * -1);
      z-index: 1;
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-2);
      margin-top: calc(var(--jolly-space-3) * -1);
      padding: var(--jolly-space-3) 0 var(--jolly-space-2);
      border-bottom: 1px solid var(--jolly-divider);
      background: var(--studio-card, var(--jolly-surface));
    }

    .line {
      display: flex;
      flex-wrap: wrap;
      gap: var(--jolly-space-2) var(--jolly-space-4);
      align-items: center;
    }

    .line .end {
      display: flex;
      gap: var(--jolly-space-1);
      margin-inline-start: auto;
    }

    .filters {
      --jolly-label-width: auto;
    }

    .filters jolly-select {
      flex: 0 1 16rem;
      min-width: 10rem;
    }

    label {
      display: flex;
      gap: var(--jolly-space-2);
      align-items: center;
      color: var(--jolly-field-label-color, var(--jolly-text));
    }

    input[type="date"] {
      box-sizing: border-box;
      width: 9rem;
      min-width: 0;
      height: var(--jolly-control-height);
      padding: 0 var(--jolly-space-1);
      border: 0;
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-control-bg);
      color: var(--jolly-text);
      font: inherit;
      color-scheme: light dark;
    }

    input[type="date"]:hover {
      background: var(--jolly-control-bg-hover);
    }

    input[type="date"]:focus {
      outline: none;
      background: var(--jolly-control-bg-focus);
    }

    .body {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--jolly-space-4);
      align-items: start;
    }

    @container (min-width: 48rem) {
      .body {
        grid-template-columns: minmax(0, 1fr) minmax(16rem, 24rem);
      }

      studio-audit-inspector {
        position: sticky;
        top: var(--studio-audit-toolbar-height, 0px);
      }
    }

    .entries {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-2);
      min-width: 0;
    }

    section {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    h3 {
      margin: 0;
      padding: var(--jolly-space-1) var(--jolly-space-2);
      color: var(--jolly-text-muted);
      font-size: 1em;
      font-weight: 600;
    }

    ol {
      display: flex;
      flex-direction: column;
      gap: 1px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .entry {
      display: grid;
      grid-template-columns: 14px auto minmax(0, 1fr) auto;
      gap: var(--jolly-space-2);
      align-items: center;
      box-sizing: border-box;
      width: 100%;
      padding: var(--jolly-space-1) var(--jolly-space-2);
      border: 0;
      border-radius: var(--jolly-radius-sm);
      background: transparent;
      color: var(--jolly-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }

    .entry:hover {
      background: var(--jolly-tab-bg-hover);
    }

    .entry:focus-visible {
      outline: 1px solid var(--jolly-focus-ring);
      outline-offset: -1px;
    }

    .entry[aria-current="true"] {
      background: var(--jolly-tab-selected-bg);
    }

    .entry jolly-icon {
      width: 14px;
      height: 14px;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--jolly-space-1);
    }

    .chip {
      --studio-audit-tone: var(--jolly-accent-fill);
      display: inline-flex;
      gap: var(--jolly-space-1);
      align-items: center;
      height: calc(var(--jolly-control-height) + 4px);
      padding: 0 var(--jolly-space-2);
      border: 0;
      border-radius: var(--jolly-radius-md);
      background: var(--jolly-control-bg);
      color: var(--jolly-text);
      font: inherit;
      cursor: pointer;
    }

    .chip:hover {
      background: var(--jolly-control-bg-hover);
    }

    .chip:focus-visible {
      outline: 1px solid var(--jolly-focus-ring);
      outline-offset: 1px;
    }

    .chip[aria-pressed="true"] {
      background: color-mix(in oklab, var(--studio-audit-tone) 22%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--studio-audit-tone) 70%, transparent);
      font-weight: 600;
    }

    .chip jolly-icon {
      width: 14px;
      height: 14px;
    }

    .text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .actor {
      font-weight: 600;
    }

    .detail,
    time {
      color: var(--jolly-text-muted);
    }

    time {
      font-variant-numeric: tabular-nums;
    }

    jolly-button[data-action="more"] {
      align-self: center;
    }
  `];

  @property({ attribute: false })
  declare user: StudioSignedIn | null;

  @property({ attribute: false })
  declare catalog: CatalogClient | null;

  @state()
  declare _selectedId: number | null;

  @query("input[data-filter=from]")
  declare private fromInput: HTMLInputElement;

  @query("input[data-filter=to]")
  declare private toInput: HTMLInputElement;

  #pages = new RemoteStateController<AuditPages>(this);
  #toolbarSize = new ResizeObserver(([entry]) => {
    this.style.setProperty(
      "--studio-audit-toolbar-height",
      `${entry.borderBoxSize[0].blockSize}px`
    );
  });

  constructor() {
    super();
    this.user = null;
    this.catalog = null;
    this._selectedId = null;
  }

  override willUpdate(
    changed: PropertyValues<this>
  ): void {
    if (changed.has("user") && this.user !== null) {
      const pages = this.user.auditPages();
      this.#pages.attach(pages);
      void pages.refresh();
    }
  }

  override render(): TemplateResult | typeof nothing {
    const { user } = this;
    const pages = this.#pages.current;
    if (user === null || pages === null) {
      return nothing;
    }

    return html`
      ${this.#toolbar(user, pages)}
      ${this.#pages.error()}
      ${this.#content(pages)}
    `;
  }

  #content(
    pages: AuditPages
  ): TemplateResult | typeof nothing {
    const { rows } = pages;
    if (rows.length === 0) {
      return pages.loading ?
        nothing :
        html`<jolly-message flush>Nothing recorded.</jolly-message>`;
    }

    const selected = rows[this.#selectedIndex(rows)];

    return html`
      <div class="body">
        <div class="entries" @keydown=${this.#onKeyDown}>
          ${auditDays(rows).map((day) => html`
            <section aria-label=${day.label}>
              <h3>${day.label}</h3>
              <ol>${day.rows.map((row) => this.#entry(row, row.id === selected.id))}</ol>
            </section>
          `)}
          ${pages.hasMore ? html`
            <jolly-button
              data-action="more"
              ?disabled=${pages.loading}
              @click=${() => pages.more()}
            >Load more</jolly-button>
          ` : nothing}
        </div>
        <studio-audit-inspector
          aria-label="Entry details"
          .row=${selected}
          .actions=${auditOpenActions(selected)
            .filter((open) => this.catalog?.record(open.target.assetId) !== undefined)}
        ></studio-audit-inspector>
      </div>
    `;
  }

  #selectedIndex(
    rows: readonly AuditRow[]
  ): number {
    return Math.max(0, rows.findIndex((row) => row.id === this._selectedId));
  }

  readonly #observeToolbar = (
    toolbar: Element | undefined
  ): void => {
    this.#toolbarSize.disconnect();
    if (toolbar !== undefined) {
      this.#toolbarSize.observe(toolbar);
    }
  };

  #toolbar(
    user: StudioSignedIn,
    pages: AuditPages
  ): TemplateResult {
    const { data } = pages.filters;
    const canManageAccess = user.rights.allows("manageAccess");
    const categories = AUDIT_CATEGORIES
      .filter((category) => canManageAccess || category !== ACCOUNTS_CATEGORY);
    const actors = pages.actors.map((actor) => {
      return {
        value: actor.key,
        label: actor.name
      };
    });
    const assets = this.catalog === null ? [] : [...this.catalog.records()]
      .map((record) => {
        return {
          value: record.id,
          label: record.path
        };
      })
      .sort((left, right) => left.label.localeCompare(right.label));

    return html`
      <div class="toolbar" ${ref(this.#observeToolbar)}>
        <div class="line">
          <div class="chips" role="group" aria-label="Category" data-filter="category">
            <button
              class="chip"
              aria-pressed=${data.category === undefined ? "true" : "false"}
              @click=${() => pages.filter({ category: undefined })}
            >
              <jolly-icon name="all-kinds"></jolly-icon>
              Everything
            </button>
            ${categories.map((category) => {
              const look = AUDIT_CATEGORY_LOOKS[category];

              return html`
                <button
                  class="chip"
                  data-category=${category}
                  style=${auditToneStyle(category)}
                  aria-pressed=${data.category === category ? "true" : "false"}
                  @click=${() => pages.filter({ category })}
                >
                  <jolly-icon name=${look.icon} tone=${look.tone}></jolly-icon>
                  ${look.label}
                </button>
              `;
            })}
          </div>
          <div class="end">
            <jolly-button
              data-action="refresh"
              icon="loop"
              ?disabled=${pages.loading}
              @click=${() => pages.refresh()}
            >Refresh</jolly-button>
            <jolly-button
              data-action="export"
              icon="export"
              ?disabled=${pages.loading}
              @click=${() => pages.export()}
            >Export CSV</jolly-button>
          </div>
        </div>
        <div class="line filters">
          <jolly-select
            data-filter="actor"
            label="Actor"
            .options=${[{ value: kAny, label: "Anyone" }, ...actors]}
            .value=${data.actor ?? kAny}
            @jolly-change=${(event: CustomEvent<{ value: string; }>) => {
              void pages.filter({ actor: event.detail.value });
            }}
          ></jolly-select>
          <jolly-select
            data-filter="asset"
            label="Asset"
            .options=${[{ value: kAny, label: "Any asset" }, ...assets]}
            .value=${data.asset ?? kAny}
            @jolly-change=${(event: CustomEvent<{ value: string; }>) => {
              void pages.filter({ asset: event.detail.value });
            }}
          ></jolly-select>
          <label>From
            <input
              type="date"
              data-filter="from"
              .value=${data.from ?? ""}
              @change=${() => {
                void pages.filter({ from: this.fromInput.value });
              }}
            >
          </label>
          <label>To
            <input
              type="date"
              data-filter="to"
              .value=${data.to ?? ""}
              @change=${() => {
                void pages.filter({ to: this.toInput.value });
              }}
            >
          </label>
        </div>
      </div>
    `;
  }

  #entry(
    row: AuditRow,
    current: boolean
  ): TemplateResult {
    const text = new AuditRowText(row);
    const look = AUDIT_CATEGORY_LOOKS[AUDIT_ROW_CATEGORIES[row.type]];
    const at = auditSpan(row).end;

    return html`
      <li data-row=${row.type}>
        <button
          class="entry"
          aria-current=${current ? "true" : "false"}
          tabindex=${current ? "0" : "-1"}
          @click=${() => {
            this._selectedId = row.id;
          }}
        >
          <jolly-icon
            name=${look.icon}
            tone=${look.tone}
            label=${look.label}
          ></jolly-icon>
          <jolly-avatar peer-id=${row.actor.id ?? row.actor.key}></jolly-avatar>
          <span class="text">
            <span class="actor">${text.actor}</span>
            <span class="action">${text.action}</span>
            ${text.detail === null ? nothing : html`
              <span class="detail">· ${text.detail}</span>
            `}
          </span>
          <time datetime=${new Date(at).toISOString()}>
            ${kTimeFormat.format(at)}
          </time>
        </button>
      </li>
    `;
  }

  readonly #onKeyDown = (
    event: KeyboardEvent
  ): void => {
    const step = kKeySteps[event.key];
    const pages = this.#pages.current;
    if (step === undefined || pages === null) {
      return;
    }

    const { rows } = pages;
    const next = rows[this.#selectedIndex(rows) + step];
    if (next === undefined) {
      return;
    }

    event.preventDefault();
    this._selectedId = next.id;
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector<HTMLElement>(".entry[aria-current=\"true\"]")?.focus();
    });
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-audit-view": AuditView;
  }
}
