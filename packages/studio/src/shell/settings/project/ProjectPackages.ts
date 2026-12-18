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
import type {
  AvailablePackage,
  ProjectSettingsReply
} from "@jolly-pixel/server";
import "@jolly-pixel/ui/elements/button";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";
import "@jolly-pixel/ui/elements/separator";

// Import Internal Dependencies
import type { StudioSignedIn } from "../../../accounts/StudioSignedIn.ts";
import { listRowStyles } from "../../listRowStyles.ts";
import { StudioErrorEvent } from "../../StudioErrorEvent.ts";
import { settingsStyles } from "../settingsStyles.ts";

// CONSTANTS
const kPackagesLabel = "Available editors";
const kPackagesDescription = "Editors and asset kinds this studio has and the " +
  "project does not use yet. Adding one acts at once.";
const kUnsavedTitle = "Save or reset your changes first";

@customElement("studio-project-packages")
export class ProjectPackages extends LitElement {
  static override styles = [settingsStyles, listRowStyles];

  @property({ attribute: false })
  declare user: Pick<StudioSignedIn, "addPackage"> | null;

  @property({ attribute: false })
  declare settings: Pick<ProjectSettingsReply, "revision" | "available"> | null;

  @property({ type: Boolean })
  declare unsaved: boolean;

  @property({ type: Boolean })
  declare disabled: boolean;

  @state()
  declare _adding: boolean;

  constructor() {
    super();
    this.user = null;
    this.settings = null;
    this.unsaved = false;
    this.disabled = false;
    this._adding = false;
  }

  override render(): TemplateResult | typeof nothing {
    const { settings } = this;
    if (settings === null || settings.available.length === 0) {
      return nothing;
    }

    return html`
      <section aria-label=${kPackagesLabel}>
        <jolly-separator
          label=${kPackagesLabel}
          description=${kPackagesDescription}
        ></jolly-separator>
        <ul class="rows" aria-label=${kPackagesLabel}>
          ${settings.available.map((available) => html`
            <li data-package=${available.name}>
              <span class="row-text">
                <span class="row-title">${available.kinds.join(", ")}</span>
                <span class="row-meta">${available.name}</span>
              </span>
              <jolly-button
                data-action="add-package"
                title=${this.unsaved ? kUnsavedTitle : nothing}
                ?disabled=${this.disabled || this.unsaved || this._adding}
                @click=${() => void this.#add(settings.revision, available)}
              >Add</jolly-button>
            </li>
          `)}
        </ul>
      </section>
    `;
  }

  async #add(
    revision: string,
    available: AvailablePackage
  ): Promise<void> {
    const confirmed = await showConfirm({
      title: `Add ${available.kinds.join(", ")} to the project?`,
      message: "The project restarts: everyone in it is disconnected for a " +
        "moment, and sees the addition after reloading the page. It cannot " +
        "be removed from the settings.",
      confirmLabel: "Add"
    });
    if (!confirmed) {
      return;
    }

    this._adding = true;
    try {
      await this.user?.addPackage({
        revision,
        name: available.name
      });
    }
    catch (error) {
      this.dispatchEvent(StudioErrorEvent.from(error));
    }
    finally {
      this._adding = false;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "studio-project-packages": ProjectPackages;
  }
}
