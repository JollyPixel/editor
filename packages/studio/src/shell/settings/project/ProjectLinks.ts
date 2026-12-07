// Import Third-party Dependencies
import {
  LitElement,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  property,
  state
} from "lit/decorators.js";
import type { JollyChangeDetail } from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/button";
import "@jolly-pixel/ui/elements/icon";
import "@jolly-pixel/ui/elements/separator";
import "@jolly-pixel/ui/elements/text";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { ProjectLinkList } from "../../../project/ProjectLinkList.ts";
import {
  LINK_PLATFORM_NAMES,
  linkBadge
} from "../../linkBadge.ts";
import { listRowStyles } from "../../listRowStyles.ts";
import { settingsStyles } from "../settingsStyles.ts";
import { SettingsEditEvent } from "../SettingsEditEvent.ts";

// CONSTANTS
const kLinksLabel = "Links";
const kLinksDescription = "Websites and social pages shown as icons on the " +
  `project's Home page. ${new Intl.ListFormat("en").format(LINK_PLATFORM_NAMES)} ` +
  "links get their logo.";

@customElement("studio-project-links")
export class ProjectLinks extends LitElement {
  static override styles = [settingsStyles, listRowStyles];

  @property({ attribute: false })
  declare value: ProjectLinkList | null;

  @property({ type: Boolean })
  declare disabled: boolean;

  @state()
  declare _pending: string;

  @state()
  declare _error: string | null;

  constructor() {
    super();
    this.value = null;
    this.disabled = false;
    this._pending = "";
    this._error = null;
  }

  override render(): TemplateResult | typeof nothing {
    const list = this.value;
    if (list === null) {
      return nothing;
    }

    return html`
      <section aria-label=${kLinksLabel}>
        <jolly-separator
          label=${kLinksLabel}
          description=${kLinksDescription}
        ></jolly-separator>
        ${list.urls.length === 0 ?
          nothing :
          html`
            <ul class="rows" aria-label=${kLinksLabel}>
              ${list.urls.map((url) => this.#row(list, url))}
            </ul>
          `}
        ${list.full ?
          nothing :
          html`
            <jolly-text
              data-field="new-link"
              label="Add link"
              placeholder="https://"
              .value=${this._pending}
              .error=${this._error}
              ?disabled=${this.disabled}
              @jolly-change=${(event: CustomEvent<JollyChangeDetail<string>>) => {
                this.#add(list, event.detail.value);
              }}
            ></jolly-text>
          `}
      </section>
    `;
  }

  #row(
    list: ProjectLinkList,
    url: string
  ): TemplateResult {
    const { label, icon } = linkBadge(url);

    return html`
      <li data-link=${url}>
        <jolly-icon name=${icon}></jolly-icon>
        <div class="row-text">
          <span class="row-title">${label}</span>
          <span class="row-meta row-title">${url}</span>
        </div>
        <jolly-button
          icon="trash"
          icon-only
          label="Remove ${label}"
          data-action="remove-link"
          ?disabled=${this.disabled}
          @click=${() => this.#edit(list.without(url))}
        ></jolly-button>
      </li>
    `;
  }

  #add(
    list: ProjectLinkList,
    value: string
  ): void {
    if (value.trim() === "") {
      this._pending = "";
      this._error = null;

      return;
    }

    try {
      this.#edit(list.with(value));
      this._pending = "";
      this._error = null;
    }
    catch (error) {
      this._pending = value;
      this._error = errorMessage(error);
    }
  }

  #edit(
    list: ProjectLinkList
  ): void {
    this.dispatchEvent(new SettingsEditEvent("links", list));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-links": ProjectLinks;
  }
}
