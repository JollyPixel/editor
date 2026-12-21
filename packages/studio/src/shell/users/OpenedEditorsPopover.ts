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
import {
  PopoverController,
  type AnchorRect
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";

// Import Internal Dependencies
import {
  CATALOG_PRESENCE_CHANGE,
  type CatalogPresence
} from "../../catalog/CatalogPresence.ts";
import { ChangeController } from "../ChangeController.ts";
import { assetOpenEvent } from "../assets/assetOpen.ts";
import { inEyeStartEvent } from "../following/inEyeStart.ts";
import {
  OpenedEditors,
  type OpenedEditor,
  type OpenedEditorsSource
} from "./OpenedEditors.ts";

export interface OpenedEditorsSubject {
  personId: string;
  name: string;
  x: number;
  y: number;
}

@customElement("studio-opened-editors")
export class OpenedEditorsPopover extends LitElement {
  static override styles = css`
    .popover {
      position: fixed;
      inset: auto;
      box-sizing: border-box;
      width: 260px;
      max-height: min(420px, 70vh);
      margin: 0;
      padding: var(--jolly-space-1);
      overflow: auto;
      border: none;
      border-radius: var(--jolly-radius-md);
      background: var(--jolly-surface-raised);
      box-shadow: var(--jolly-shadow-overlay);
      color: var(--jolly-text);
      font: inherit;
    }

    .head,
    .note {
      margin: 0;
      padding: var(--jolly-space-1) var(--jolly-space-2);
    }

    .top {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-2);
      padding-inline-end: var(--jolly-space-1);

      --jolly-control-height: 20px;
    }

    .head {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      font-size: 1em;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .top jolly-button {
      opacity: 1;
    }

    .place,
    .note,
    .state {
      color: var(--jolly-text-muted);
      font-weight: 400;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: var(--jolly-space-2);
      min-height: 26px;
      padding-inline: var(--jolly-space-2);
      border-radius: var(--jolly-radius-sm);

      --jolly-control-height: 20px;
    }

    li:hover,
    li:focus-within {
      background: var(--jolly-control-bg-hover);
    }

    li[data-active] .title {
      color: var(--jolly-accent-text);
    }

    .title {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    jolly-button {
      flex: 0 0 auto;
      opacity: 0;
    }

    li:hover jolly-button,
    li:focus-within jolly-button {
      opacity: 1;
    }
  `;

  @state()
  declare _subject: OpenedEditorsSubject | null;

  @query(".popover")
  declare _popover: HTMLElement | null;

  #source: OpenedEditorsSource | null = null;
  #presence = new ChangeController<CatalogPresence>(this, CATALOG_PRESENCE_CHANGE);
  #popup = new PopoverController(this, {
    anchor: () => this.#anchor(),
    popover: () => this._popover,
    side: "left",
    onClose: () => {
      this._subject = null;
    }
  });

  constructor() {
    super();
    this._subject = null;
  }

  set source(
    source: OpenedEditorsSource | null
  ) {
    this.#source = source;
    if (source !== null && source.presence !== null) {
      this.#presence.attach(source.presence);
    }
    this.requestUpdate();
  }

  async show(
    subject: OpenedEditorsSubject
  ): Promise<void> {
    this._subject = subject;
    await this.updateComplete;
    this.#popup.show();
  }

  override render(): TemplateResult {
    return html`
      <div
        class="popover"
        popover
        role="dialog"
        aria-label="Opened editors"
        @beforetoggle=${this.#popup.onBeforeToggle}
        @toggle=${this.#popup.onToggle}
      >${this.#content()}</div>
    `;
  }

  #content(): TemplateResult | typeof nothing {
    const subject = this._subject;
    const source = this.#source;
    if (subject === null || source === null) {
      return nothing;
    }

    const editors = new OpenedEditors(
      source.presence?.people.whereabouts(subject.personId) ?? null,
      source
    );
    const { rows, unreadable, place } = editors;

    return html`
      <div class="top">
        <h2 class="head" title=${subject.name}>
          ${subject.name}
          ${place === null ? nothing : html`
            <span class="place">· on ${place}</span>
          `}
        </h2>
        <jolly-button
          title="Watch as them"
          ?disabled=${source.presence?.people.watchesLocal(subject.personId) === true}
          @click=${() => this.#watch(subject.personId)}
        >In-eye</jolly-button>
      </div>
      ${rows.length === 0 && unreadable === 0 ?
        html`<p class="note">No editor open</p>` :
        nothing}
      <ul>
        ${rows.map((row) => this.#row(row, subject.personId))}
      </ul>
      ${unreadable === 0 ? nothing : html`
        <p class="note">${unreadable === 1 ?
          "1 asset you can't open" :
          `${unreadable} assets you can't open`}</p>
      `}
    `;
  }

  #row(
    row: OpenedEditor,
    personId: string
  ): TemplateResult {
    return html`
      <li ?data-active=${row.active} title=${row.path}>
        <jolly-icon name=${row.icon}></jolly-icon>
        <span class="title">${row.title}</span>
        ${row.active ? html`<span class="state">Editing</span>` : nothing}
        <jolly-button
          variant="accent"
          @click=${() => this.#join(row.assetId, personId)}
        >${row.mine ? "Go to" : "Join"}</jolly-button>
      </li>
    `;
  }

  #join(
    assetId: string,
    personId: string
  ): void {
    this.#popup.hide();
    this.dispatchEvent(assetOpenEvent(assetId, {
      joinPeer: personId
    }));
  }

  #watch(
    personId: string
  ): void {
    this.#popup.hide();
    this.dispatchEvent(inEyeStartEvent(personId));
  }

  #anchor(): AnchorRect | null {
    const subject = this._subject;

    return subject === null ?
      null :
      {
        top: subject.y,
        bottom: subject.y,
        left: subject.x,
        right: subject.x
      };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-opened-editors": OpenedEditorsPopover;
  }
}
