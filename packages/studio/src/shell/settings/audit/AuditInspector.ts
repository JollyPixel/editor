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
  property
} from "lit/decorators.js";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";
import {
  AUDIT_ROW_CATEGORIES,
  auditSpan,
  type AuditRow,
  type AuditSpan
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { AuditRowText } from "../../../audit/AuditRowText.ts";
import { SettingsDiff } from "../../../audit/SettingsDiff.ts";
import { assetOpenEvent } from "../../assets/assetOpen.ts";
import {
  AUDIT_CATEGORY_LOOKS,
  auditCategoryStyles,
  auditToneStyle
} from "./auditCategories.ts";
import type { AuditOpenAction } from "./auditOpenActions.ts";

// CONSTANTS
const kDateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short"
});
const kTimeFormat = new Intl.DateTimeFormat(undefined, {
  timeStyle: "short"
});

@customElement("studio-audit-inspector")
export class AuditInspector extends LitElement {
  static override styles = [auditCategoryStyles, css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--jolly-space-3);
      padding: var(--jolly-space-3);
      border-radius: var(--jolly-radius-md);
      background: var(--jolly-surface-raised);
    }

    header {
      display: flex;
      flex-wrap: wrap;
      gap: var(--jolly-space-2);
      align-items: center;
      color: var(--jolly-text-muted);
    }

    .category {
      display: inline-flex;
      gap: var(--jolly-space-1);
      align-items: center;
      padding: 2px var(--jolly-space-2) 2px var(--jolly-space-1);
      border-radius: var(--jolly-radius-sm);
      background: color-mix(in oklab, var(--studio-audit-tone) 18%, transparent);
      color: var(--studio-audit-tone);
      font-weight: 600;
    }

    .category jolly-icon {
      width: 14px;
      height: 14px;
    }

    h3 {
      margin: 0;
      font-size: 1.15em;
      font-weight: 400;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }

    dl,
    .diff {
      display: grid;
      gap: var(--jolly-space-1) var(--jolly-space-3);
      margin: 0;
    }

    dl {
      grid-template-columns: max-content minmax(0, 1fr);
    }

    dt,
    .muted {
      color: var(--jolly-text-muted);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .diff {
      grid-template-columns: minmax(0, 1fr) auto auto auto;
      padding: var(--jolly-space-2);
      border-radius: var(--jolly-radius-sm);
      background: var(--jolly-surface-sunken);
      font-variant-numeric: tabular-nums;
    }

    .diff span {
      overflow-wrap: anywhere;
    }

    .before {
      color: var(--jolly-danger);
      text-decoration: line-through;
    }

    .after {
      color: var(--jolly-success);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--jolly-space-1);
    }
  `];

  @property({ attribute: false })
  declare row: AuditRow | null;

  @property({ attribute: false })
  declare actions: readonly AuditOpenAction[];

  constructor() {
    super();
    this.row = null;
    this.actions = [];
  }

  override render(): TemplateResult | typeof nothing {
    const { row } = this;
    if (row === null) {
      return nothing;
    }

    const text = new AuditRowText(row);
    const category = AUDIT_ROW_CATEGORIES[row.type];
    const look = AUDIT_CATEGORY_LOOKS[category];
    const span = auditSpan(row);

    return html`
      <header>
        <span class="category" style=${auditToneStyle(category)}>
          <jolly-icon name=${look.icon} tone=${look.tone}></jolly-icon>
          ${look.label}
        </span>
        <time datetime=${new Date(span.end).toISOString()}>${when(span)}</time>
      </header>
      <h3><strong>${text.actor}</strong> ${text.action}</h3>
      ${text.facts.length === 0 ? nothing : html`
        <dl>
          ${text.facts.map((fact) => html`
            <dt>${fact.label}</dt>
            <dd>${fact.value}</dd>
          `)}
        </dl>
      `}
      ${row.type === "settings" ? this.#diff(new SettingsDiff(row.before, row.after)) : nothing}
      ${this.#actions()}
    `;
  }

  #diff(
    diff: SettingsDiff
  ): TemplateResult {
    return html`
      ${diff.changed.length === 0 ?
        html`<span class="muted">No value changed.</span>` :
        html`
          <div class="diff" aria-label="Changed values">
            ${diff.changed.map((line) => html`
              <span data-key=${line.key}>${line.key}</span>
              <span class="before">${line.before}</span>
              <span class="muted" aria-label="to">→</span>
              <span class="after">${line.after}</span>
            `)}
          </div>
        `}
      ${diff.unchanged === 0 ? nothing : html`
        <span class="muted">
          ${diff.unchanged} ${diff.unchanged === 1 ? "value" : "values"} unchanged
        </span>
      `}
    `;
  }

  #actions(): TemplateResult | typeof nothing {
    if (this.actions.length === 0) {
      return nothing;
    }

    return html`
      <div class="actions">
        ${this.actions.map((open) => html`
          <jolly-button
            data-action=${open.action}
            icon=${open.icon}
            @click=${() => {
              const { assetId, ...options } = open.target;
              this.dispatchEvent(assetOpenEvent(assetId, options));
            }}
          >${open.label}</jolly-button>
        `)}
      </div>
    `;
  }
}

function when(
  span: AuditSpan
): string {
  if (span.start === span.end) {
    return kDateTimeFormat.format(span.end);
  }

  return `${kDateTimeFormat.format(span.start)} → ${kTimeFormat.format(span.end)}`;
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-audit-inspector": AuditInspector;
  }
}
