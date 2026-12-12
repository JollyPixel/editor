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
import { formatMilliseconds } from "@jolly-pixel/utils";

export interface TimingRow {
  readonly name: string;
  readonly cpu: number;
  readonly gpu: number | null;
}

@customElement("jolly-timing-table")
export class TimingTableElement extends LitElement {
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
      padding: var(--jolly-space-1, 4px) var(--jolly-space-2, 8px);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: var(--jolly-font-numeric, tabular-nums);
    }

    th {
      color: var(--jolly-text-muted);
      font-weight: 400;
      text-align: start;
    }

    th,
    td {
      height: var(--jolly-row-height, 20px);
      padding: 0 var(--jolly-space-2, 8px) 0 0;
      border-block-end: 1px solid color-mix(in oklab, var(--jolly-text) 8%, transparent);
      white-space: nowrap;
    }

    .time {
      width: 72px;
      text-align: end;
    }

    .name {
      position: relative;
      overflow: hidden;
      max-width: 0;
      text-overflow: ellipsis;
    }

    .share {
      position: absolute;
      inset-block: 3px;
      inset-inline-start: 0;
      border-radius: var(--jolly-radius-sm, 2px);
      background: color-mix(in oklab, var(--jolly-accent-fill) 22%, transparent);
    }

    .label {
      position: relative;
    }

    .empty,
    .note {
      margin: var(--jolly-space-1, 4px) 0 0;
      color: var(--jolly-text-muted);
    }
  `;

  @property({ attribute: false })
  declare rows: readonly TimingRow[];

  @property({ type: String })
  declare note: string;

  @property({ type: String })
  declare empty: string;

  constructor() {
    super();

    this.rows = [];
    this.note = "";
    this.empty = "Nothing measured yet";
  }

  override render(): TemplateResult {
    const highest = Math.max(0, ...this.rows.map((row) => Math.max(row.cpu, row.gpu ?? 0)));

    return html`
      <div class="content">
        ${this.rows.length === 0 ?
          html`<p class="empty" part="empty">${this.empty}</p>` :
          html`
            <table part="table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col" class="time">CPU</th>
                  <th scope="col" class="time">GPU</th>
                </tr>
              </thead>
              <tbody>
                ${this.rows.map((row) => this.#renderRow(row, highest))}
              </tbody>
            </table>
          `}
        ${this.note === "" ? nothing : html`<p class="note" part="note">${this.note}</p>`}
      </div>
    `;
  }

  #renderRow(
    row: TimingRow,
    highest: number
  ): TemplateResult {
    const share = highest > 0 ? Math.max(row.cpu, row.gpu ?? 0) / highest : 0;

    return html`
      <tr data-name=${row.name}>
        <td class="name" title=${row.name}>
          <span class="share" style="width: ${(share * 100).toFixed(1)}%"></span>
          <span class="label">${row.name}</span>
        </td>
        <td class="time">${formatMilliseconds(row.cpu)}</td>
        <td class="time">${row.gpu === null ? "–" : formatMilliseconds(row.gpu)}</td>
      </tr>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-timing-table": TimingTableElement;
  }
}
