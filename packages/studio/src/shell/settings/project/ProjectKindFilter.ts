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
import { fieldTextIndent } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/separator";
import type { KindFilter } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  AssetKindSet,
  type AssetKindEntry
} from "../../../catalog/AssetKindSet.ts";
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";

// CONSTANTS
const kEditorsLabel = "Editors & kinds";
const kEditorsDescription = "The kinds the asset tree offers as filter " +
  "buttons, grouped by the editor that opens them. A highlighted kind gets a " +
  "button once the project has an asset of it; click a kind to hide or show " +
  "its button.";
const kNoEditorLabel = "No editor";

@customElement("studio-project-kind-filter")
export class ProjectKindFilter extends LitElement {
  static override styles = [settingsStyles, css`
    dl {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: var(--jolly-space-2) var(--jolly-space-3);
      align-items: start;
      margin: 0;

      ${fieldTextIndent}
    }

    dt {
      padding-block: var(--jolly-space-1);
      color: var(--jolly-text-muted);
      overflow-wrap: anywhere;
    }

    dd {
      display: flex;
      flex-wrap: wrap;
      gap: var(--jolly-space-1);
      margin: 0;
    }
  `];

  @property({ attribute: false })
  declare kinds: AssetKindSet;

  @property({ attribute: false })
  declare value: KindFilter | null;

  @property({ type: Boolean })
  declare disabled: boolean;

  constructor() {
    super();
    this.kinds = AssetKindSet.EMPTY;
    this.value = null;
    this.disabled = false;
  }

  override render(): TemplateResult | typeof nothing {
    const filter = this.value;
    if (filter === null) {
      return nothing;
    }

    return html`
      <section aria-label=${kEditorsLabel}>
        <jolly-separator
          label=${kEditorsLabel}
          description=${kEditorsDescription}
        ></jolly-separator>
        <dl>
          ${this.kinds.byEditor().map((row) => html`
            <dt>${row.package ?? kNoEditorLabel}</dt>
            <dd>${row.kinds.map((entry) => this.#chip(filter, entry))}</dd>
          `)}
        </dl>
      </section>
    `;
  }

  #chip(
    filter: KindFilter,
    entry: AssetKindEntry
  ): TemplateResult {
    const shown = filter.shows(entry.kind);

    return html`
      <jolly-button
        data-kind=${entry.kind}
        icon=${this.kinds.kindIcon(entry.kind)}
        variant=${shown ? "accent" : "default"}
        title=${shown ? "Offered in the kind filter" : "Hidden from the kind filter"}
        .pressed=${shown}
        ?disabled=${this.disabled}
        @click=${() => {
          this.dispatchEvent(new SettingsEditEvent(
            "kindFilter",
            filter.with(entry.kind, !shown)
          ));
        }}
      >${entry.label}</jolly-button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-kind-filter": ProjectKindFilter;
  }
}
